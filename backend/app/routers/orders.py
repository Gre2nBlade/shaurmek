from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.errors import AppError
from app.models import Order, OrderStatus
from app.routers.common import to_utc
from app.schemas import InsufficientStockOut, OrderIn, OrderOut, Page
from app.security import get_current_user
from app.services import orders as svc
from app.services.uow import commit

router = APIRouter(prefix="/orders", tags=["Заказы"], dependencies=[Depends(get_current_user)])


@router.post("", response_model=OrderOut, status_code=201,
             responses={409: {"model": InsufficientStockOut,
                              "description": "Не хватает ингредиентов — заказ отклонён, списаний нет"}})
def create_order(body: OrderIn, db: Session = Depends(get_db)):
    res = svc.create_order(db, body.items, clock.now())
    commit(db)
    if res.rejected:
        payload = InsufficientStockOut(
            detail="Недостаточно ингредиентов для выполнения заказа", code="INSUFFICIENT_STOCK",
            order_id=res.order.id, order_number=res.order.order_number, shortages=res.shortages)
        return JSONResponse(status_code=409, content=payload.model_dump(mode="json"))
    return svc.order_out(res)


@router.get("", response_model=Page[OrderOut])
def list_orders(status: OrderStatus | None = None, date_from: datetime | None = None,
                date_to: datetime | None = None, limit: int = Query(50, ge=1, le=500),
                offset: int = Query(0, ge=0), db: Session = Depends(get_db)):
    q = select(Order)
    if status:
        q = q.where(Order.status == status)
    if date_from:
        q = q.where(Order.created_at >= to_utc(date_from))
    if date_to:
        q = q.where(Order.created_at <= to_utc(date_to))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Order.created_at.desc(), Order.id).limit(limit).offset(offset)).all()
    return {"items": [svc.order_row_out(o) for o in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: UUID, db: Session = Depends(get_db)):
    o = db.get(Order, order_id)
    if not o:
        raise AppError(404, "ORDER_NOT_FOUND", "Заказ не найден")
    return svc.order_row_out(o)
