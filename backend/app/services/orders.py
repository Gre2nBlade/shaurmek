import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Dish, MovementType, Order, OrderItem, OrderStatus, Product
from app.schemas import OrderItemIn
from app.services.inventory import ZERO, consume, load_eligible
from app.services.uow import emit


@dataclass
class OrderResult:
    order: Order
    shortages: list[dict] = field(default_factory=list)
    consumption: list[dict] = field(default_factory=list)

    @property
    def rejected(self) -> bool:
        return bool(self.shortages)


def _order_number(now: datetime) -> str:
    return f"ORD-{now:%y%m%d}-{uuid.uuid4().hex[:6].upper()}"


def create_order(db: Session, items: list[OrderItemIn], now: datetime) -> OrderResult:
    qty_by_dish: dict[uuid.UUID, int] = defaultdict(int)
    for it in items:
        qty_by_dish[it.dish_id] += it.quantity
    dishes = {d.id: d for d in db.scalars(select(Dish).where(Dish.id.in_(list(qty_by_dish))))}
    missing = qty_by_dish.keys() - dishes.keys()
    if missing:
        raise AppError(404, "DISH_NOT_FOUND", "Блюдо не найдено", {"dish_ids": [str(m) for m in missing]})
    inactive = [d.name for d in dishes.values() if not d.is_active]
    if inactive:
        raise AppError(422, "DISH_INACTIVE", "Блюдо выведено из меню: " + ", ".join(inactive))

    need: dict[uuid.UUID, Decimal] = defaultdict(lambda: ZERO)
    products: dict[uuid.UUID, Product] = {}
    for did, n in qty_by_dish.items():
        for ing in dishes[did].ingredients:
            need[ing.product_id] += ing.quantity * n
            products[ing.product_id] = ing.product

    batches = load_eligible(db, now, need.keys(), lock=True)
    shortages = []
    for pid in sorted(need, key=str):
        avail = sum((b.remaining_qty for b in batches.get(pid, [])), ZERO)
        if avail < need[pid]:
            p = products[pid]
            shortages.append({"product_id": pid, "name": p.name, "unit": p.unit, "required_qty": need[pid],
                              "available_qty": avail, "shortage_qty": need[pid] - avail})

    total = sum((dishes[d].price * n for d, n in qty_by_dish.items()), ZERO)
    order = Order(order_number=_order_number(now), created_at=now, total_amount=total,
                  status=OrderStatus.REJECTED if shortages else OrderStatus.COMPLETED)
    for did, n in qty_by_dish.items():
        order.items.append(OrderItem(dish_id=did, quantity=n, unit_price=dishes[did].price))
    if shortages:
        order.rejection_reason = {"shortages": [
            {**s, "product_id": str(s["product_id"]), "unit": s["unit"].value,
             "required_qty": float(s["required_qty"]), "available_qty": float(s["available_qty"]),
             "shortage_qty": float(s["shortage_qty"])} for s in shortages]}
    db.add(order)
    db.flush()

    if shortages:
        emit(db, "order.rejected", {"order_id": order.id, "order_number": order.order_number,
                                    "shortages": shortages})
        return OrderResult(order, shortages=shortages)

    consumption = []
    for pid in sorted(need, key=str):
        left = need[pid]
        allocations = []
        for b in batches[pid]:
            if left <= 0:
                break
            take = min(b.remaining_qty, left)
            consume(db, b, take, MovementType.ORDER_OUT, now, order_id=order.id)
            allocations.append({"batch_id": b.id, "batch_code": b.code, "quantity": take})
            left -= take
        p = products[pid]
        consumption.append({"product_id": pid, "name": p.name, "unit": p.unit, "quantity": need[pid],
                            "batches": allocations})
    db.flush()
    emit(db, "order.created", {"order_id": order.id, "order_number": order.order_number,
                               "total_amount": total,
                               "items": [{"dish_id": d, "quantity": n} for d, n in qty_by_dish.items()]})
    emit(db, "stock.updated", {"reason": "order", "order_id": order.id,
                               "product_ids": sorted(need, key=str)})
    return OrderResult(order, consumption=consumption)


def order_out(res: OrderResult) -> dict:
    o = res.order
    return {
        "id": o.id, "order_number": o.order_number, "status": o.status, "total_amount": o.total_amount,
        "created_at": o.created_at,
        "items": [{"dish_id": i.dish_id, "dish_name": i.dish.name, "quantity": i.quantity,
                   "unit_price": i.unit_price} for i in o.items],
        "shortages": res.shortages, "consumption": res.consumption,
    }


def order_row_out(o: Order) -> dict:
    shortages = []
    for s in (o.rejection_reason or {}).get("shortages", []):
        shortages.append({**s, "product_id": uuid.UUID(s["product_id"])})
    return order_out(OrderResult(o, shortages=shortages))
