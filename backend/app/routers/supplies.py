from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.models import Supply
from app.routers.common import to_utc
from app.schemas import Page, SupplyIn, SupplyOut
from app.security import require_manager
from app.services import inventory
from app.services.uow import commit

router = APIRouter(prefix="/supplies", tags=["Поставки"], dependencies=[Depends(require_manager)])


@router.post("", response_model=SupplyOut, status_code=201)
def create_supply(body: SupplyIn, db: Session = Depends(get_db)):
    supply = inventory.create_supply(db, body, clock.now())
    commit(db)
    return inventory.supply_out(supply)


@router.get("", response_model=Page[SupplyOut])
def list_supplies(date_from: datetime | None = None, date_to: datetime | None = None,
                  limit: int = Query(50, ge=1, le=500), offset: int = Query(0, ge=0),
                  db: Session = Depends(get_db)):
    q = select(Supply)
    if date_from:
        q = q.where(Supply.received_at >= to_utc(date_from))
    if date_to:
        q = q.where(Supply.received_at <= to_utc(date_to))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Supply.received_at.desc(), Supply.id).limit(limit).offset(offset)).all()
    return {"items": [inventory.supply_out(s) for s in rows], "total": total, "limit": limit, "offset": offset}
