from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import (Batch, BatchStatus, Direction, InventoryMovement, MovementType,
                        Product, Supply)
from app.schemas import SupplyIn, WriteOffIn
from app.services.uow import emit

ZERO = Decimal(0)
CRITICAL_MIN_HOURS = 2


def dec(x) -> Decimal:
    return ZERO if x is None else Decimal(str(x))


def ttl_seconds(batch: Batch, now: datetime) -> int:
    return int((batch.expires_at - now).total_seconds())


def freshness(batch: Batch, product: Product, now: datetime) -> str:
    if batch.status == BatchStatus.EXPIRED or batch.expires_at <= now:
        return "EXPIRED"
    if batch.status == BatchStatus.DEPLETED or batch.remaining_qty <= 0:
        return "DEPLETED"
    ttl_h = (batch.expires_at - now).total_seconds() / 3600
    warn = product.expiry_warning_hours
    if ttl_h <= max(CRITICAL_MIN_HOURS, 0.25 * warn):
        return "CRITICAL"
    if ttl_h <= warn:
        return "EXPIRING_SOON"
    return "FRESH"


def batch_out(b: Batch, now: datetime) -> dict:
    return {
        "id": b.id, "code": b.code, "supply_id": b.supply_id, "product_id": b.product_id,
        "product_name": b.product.name, "unit": b.product.unit,
        "initial_qty": b.initial_qty, "remaining_qty": b.remaining_qty, "expired_qty": b.expired_qty,
        "received_at": b.received_at, "expires_at": b.expires_at,
        "remaining_ttl_seconds": max(0, ttl_seconds(b, now)),
        "status": b.status, "freshness": freshness(b, b.product, now),
    }


def movement_out(m: InventoryMovement) -> dict:
    return {
        "id": m.id, "movement_type": m.movement_type, "direction": m.direction,
        "product_id": m.product_id, "product_name": m.product.name, "unit": m.product.unit,
        "batch_id": m.batch_id, "batch_code": "B-" + m.batch_id.hex[:6].upper(),
        "supply_id": m.supply_id, "order_id": m.order_id,
        "quantity_delta": m.quantity_delta, "balance_after_batch": m.balance_after_batch,
        "reason": m.reason, "created_at": m.created_at,
    }


def supply_out(s: Supply) -> dict:
    return {
        "id": s.id, "supply_number": s.supply_number, "supplier_name": s.supplier_name,
        "comment": s.comment, "received_at": s.received_at, "created_at": s.created_at,
        "items": [{"batch_id": b.id, "batch_code": b.code, "product_id": b.product_id,
                   "product_name": b.product.name, "unit": b.product.unit,
                   "quantity": b.initial_qty, "expires_at": b.expires_at} for b in s.batches],
    }


def _eligible(now: datetime):
    return (Batch.status == BatchStatus.ACTIVE, Batch.expires_at > now, Batch.remaining_qty > 0)


def load_eligible(db: Session, now: datetime, product_ids=None, lock: bool = False) -> dict[UUID, list[Batch]]:
    q = (select(Batch).where(*_eligible(now))
         .order_by(Batch.product_id, Batch.expires_at, Batch.received_at, Batch.id))
    if product_ids is not None:
        q = q.where(Batch.product_id.in_(list(product_ids)))
    if lock:
        q = q.with_for_update()
    result: dict[UUID, list[Batch]] = defaultdict(list)
    for b in db.scalars(q):
        result[b.product_id].append(b)
    return result


def available_by_product(db: Session, now: datetime) -> dict[UUID, Decimal]:
    rows = db.execute(
        select(Batch.product_id, func.sum(Batch.remaining_qty)).where(*_eligible(now)).group_by(Batch.product_id))
    return {pid: dec(total) for pid, total in rows}


def consume(db: Session, batch: Batch, qty: Decimal, mtype: MovementType, now: datetime,
            order_id: UUID | None = None, reason: str | None = None) -> InventoryMovement:
    batch.remaining_qty = batch.remaining_qty - qty
    if batch.remaining_qty <= 0 and batch.status == BatchStatus.ACTIVE:
        batch.status = BatchStatus.DEPLETED
    mv = InventoryMovement(
        movement_type=mtype, direction=Direction.OUT, product_id=batch.product_id, batch_id=batch.id,
        supply_id=batch.supply_id, order_id=order_id, quantity_delta=-qty,
        balance_after_batch=batch.remaining_qty, reason=reason, created_at=now)
    db.add(mv)
    return mv


def _next_supply_number(db: Session, at: datetime) -> str:
    n = (db.scalar(select(func.count()).select_from(Supply)) or 0) + 1
    while True:
        number = f"SUP-{at.year}-{n:04d}"
        if not db.scalar(select(Supply.id).where(Supply.supply_number == number)):
            return number
        n += 1


def create_supply(db: Session, data: SupplyIn, now: datetime) -> Supply:
    received_at = data.received_at or now
    ids = {i.product_id for i in data.items}
    products = {p.id: p for p in db.scalars(select(Product).where(Product.id.in_(ids)))}
    missing = ids - products.keys()
    if missing:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Продукт не найден",
                       {"product_ids": [str(m) for m in missing]})
    number = data.supply_number or _next_supply_number(db, received_at)
    if db.scalar(select(Supply.id).where(Supply.supply_number == number)):
        raise AppError(409, "SUPPLY_NUMBER_EXISTS", f"Поставка {number} уже зарегистрирована")

    supply = Supply(supply_number=number, supplier_name=data.supplier_name, comment=data.comment,
                    received_at=received_at, created_at=now)
    db.add(supply)
    db.flush()
    for item in data.items:
        p = products[item.product_id]
        hours = item.shelf_life_hours or p.default_shelf_life_hours
        expires = item.expires_at or received_at + timedelta(hours=hours)
        if expires <= received_at or expires <= now:
            raise AppError(422, "INVALID_EXPIRY",
                           f"Срок годности «{p.name}» уже истёк или раньше даты приёмки")
        batch = Batch(supply_id=supply.id, product_id=p.id, initial_qty=item.quantity,
                      remaining_qty=item.quantity, received_at=received_at, expires_at=expires,
                      status=BatchStatus.ACTIVE, created_at=now)
        db.add(batch)
        db.flush()
        db.add(InventoryMovement(
            movement_type=MovementType.SUPPLY_IN, direction=Direction.IN, product_id=p.id,
            batch_id=batch.id, supply_id=supply.id, quantity_delta=item.quantity,
            balance_after_batch=item.quantity, created_at=now))
    db.flush()
    db.refresh(supply)
    emit(db, "stock.updated", {"reason": "supply", "supply_id": supply.id,
                               "product_ids": sorted(ids, key=str)})
    return supply


def write_off(db: Session, data: WriteOffIn, now: datetime) -> list[InventoryMovement]:
    movements: list[InventoryMovement] = []
    if data.batch_id:
        batch = db.scalar(select(Batch).where(Batch.id == data.batch_id).with_for_update())
        if not batch:
            raise AppError(404, "BATCH_NOT_FOUND", "Партия не найдена")
        if batch.status != BatchStatus.ACTIVE or batch.remaining_qty <= 0:
            raise AppError(409, "BATCH_NOT_ACTIVE", "Партия уже израсходована или списана")
        qty = data.quantity or batch.remaining_qty
        if qty > batch.remaining_qty:
            raise AppError(422, "QTY_EXCEEDS_BATCH",
                           f"Остаток партии {batch.code}: {batch.remaining_qty}, запрошено {qty}")
        movements.append(consume(db, batch, qty, MovementType.MANUAL_WRITEOFF, now, reason=data.reason))
        product_ids = [batch.product_id]
    else:
        product = db.get(Product, data.product_id)
        if not product:
            raise AppError(404, "PRODUCT_NOT_FOUND", "Продукт не найден")
        batches = load_eligible(db, now, [product.id], lock=True).get(product.id, [])
        have = sum((b.remaining_qty for b in batches), ZERO)
        if have < data.quantity:
            raise AppError(409, "INSUFFICIENT_STOCK",
                           f"Недостаточно «{product.name}» для списания: есть {have}, нужно {data.quantity}")
        left = data.quantity
        for b in batches:
            if left <= 0:
                break
            take = min(b.remaining_qty, left)
            movements.append(consume(db, b, take, MovementType.MANUAL_WRITEOFF, now, reason=data.reason))
            left -= take
        product_ids = [product.id]
    db.flush()
    emit(db, "stock.updated", {"reason": "write_off", "product_ids": product_ids})
    return movements
