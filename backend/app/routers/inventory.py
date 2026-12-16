from collections import defaultdict
from datetime import datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.models import Batch, BatchStatus, InventoryMovement, MovementType, Product, User
from app.routers.common import to_utc
from app.schemas import (BatchOut, InventorySummaryItem, MovementOut, Page, WriteOffIn, WriteOffOut)
from app.security import get_current_user, require_manager
from app.services import inventory as svc
from app.services.inventory import ZERO, freshness
from app.services.uow import commit

router = APIRouter(prefix="/inventory", tags=["Склад и журнал"])


@router.get("/summary", response_model=list[InventorySummaryItem])
def summary(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = clock.now()
    products = list(db.scalars(select(Product).order_by(Product.name)))
    active = defaultdict(list)
    for b in db.scalars(select(Batch).where(Batch.status == BatchStatus.ACTIVE, Batch.remaining_qty > 0)):
        active[b.product_id].append(b)
    written_off = {pid: svc.dec(t) for pid, t in db.execute(
        select(Batch.product_id, func.sum(Batch.expired_qty)).group_by(Batch.product_id))}
    out = []
    for p in products:
        s = {"FRESH": ZERO, "EXPIRING_SOON": ZERO, "CRITICAL": ZERO, "EXPIRED": ZERO}
        live = []
        for b in active.get(p.id, []):
            fr = freshness(b, p, now)
            s[fr] += b.remaining_qty
            if fr != "EXPIRED":
                live.append(b)
        available = s["FRESH"] + s["EXPIRING_SOON"] + s["CRITICAL"]
        out.append({
            "product_id": p.id, "name": p.name, "category": p.category, "unit": p.unit,
            "min_stock_threshold": p.min_stock_threshold, "available_qty": available,
            "fresh_qty": s["FRESH"], "expiring_soon_qty": s["EXPIRING_SOON"], "critical_qty": s["CRITICAL"],
            "expired_pending_qty": s["EXPIRED"], "expired_written_off_qty": written_off.get(p.id, ZERO),
            "active_batches": len(live),
            "nearest_expires_at": min((b.expires_at for b in live), default=None),
            "below_min_threshold": available <= p.min_stock_threshold})
    return out


@router.get("/batches", response_model=Page[BatchOut])
def batches(product_id: UUID | None = None, supply_id: UUID | None = None,
            status: BatchStatus | None = Query(None, description="Статус партии в БД"),
            freshness_status: str | None = Query(
                None, alias="freshness", pattern="^(FRESH|EXPIRING_SOON|CRITICAL|EXPIRED|DEPLETED)$",
                description="Вычисляемый статус свежести"),
            include_closed: bool = Query(False, description="Включить израсходованные и списанные партии"),
            limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0),
            _: User = Depends(get_current_user),
            db: Session = Depends(get_db)):
    now = clock.now()
    q = select(Batch)
    if product_id:
        q = q.where(Batch.product_id == product_id)
    if supply_id:
        q = q.where(Batch.supply_id == supply_id)
    if status:
        q = q.where(Batch.status == status)
    elif not include_closed and not freshness_status:
        q = q.where(Batch.status == BatchStatus.ACTIVE)
    q = q.order_by(Batch.expires_at, Batch.received_at, Batch.id)
    if freshness_status:
        rows = [b for b in db.scalars(q) if freshness(b, b.product, now) == freshness_status]
        total, rows = len(rows), rows[offset:offset + limit]
    else:
        total = db.scalar(select(func.count()).select_from(q.order_by(None).subquery()))
        rows = db.scalars(q.limit(limit).offset(offset)).all()
    return {"items": [svc.batch_out(b, now) for b in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/movements", response_model=Page[MovementOut])
def movements(date_from: datetime | None = None, date_to: datetime | None = None,
              product_id: UUID | None = None, batch_id: UUID | None = None, order_id: UUID | None = None,
              movement_type: MovementType | None = None,
              limit: int = Query(100, ge=1, le=1000), offset: int = Query(0, ge=0),
              _: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    q = select(InventoryMovement)
    if date_from:
        q = q.where(InventoryMovement.created_at >= to_utc(date_from))
    if date_to:
        q = q.where(InventoryMovement.created_at <= to_utc(date_to))
    if product_id:
        q = q.where(InventoryMovement.product_id == product_id)
    if batch_id:
        q = q.where(InventoryMovement.batch_id == batch_id)
    if order_id:
        q = q.where(InventoryMovement.order_id == order_id)
    if movement_type:
        q = q.where(InventoryMovement.movement_type == movement_type)
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(InventoryMovement.created_at.desc(), InventoryMovement.id)
                      .limit(limit).offset(offset)).all()
    return {"items": [svc.movement_out(m) for m in rows], "total": total, "limit": limit, "offset": offset}


@router.post("/write-off", response_model=WriteOffOut, status_code=201)
def write_off(body: WriteOffIn, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    mvs = svc.write_off(db, body, clock.now())
    commit(db)
    return {"movements": [svc.movement_out(m) for m in mvs],
            "total_written_off": sum((-m.quantity_delta for m in mvs), ZERO)}
