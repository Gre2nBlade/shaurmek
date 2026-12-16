from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock
from app.models import AlertLevel, Batch, BatchStatus, ExpiryAlert, InventoryMovement, MovementType, Direction
from app.services.inventory import freshness, ttl_seconds
from app.services.uow import emit


def _alert_exists(db: Session, batch_id, level: AlertLevel) -> bool:
    return db.scalar(select(ExpiryAlert.id).where(
        ExpiryAlert.batch_id == batch_id, ExpiryAlert.alert_level == level)) is not None


def expire_batches(db: Session, now: datetime) -> int:
    batches = db.scalars(select(Batch).where(
        Batch.status == BatchStatus.ACTIVE, Batch.expires_at <= now, Batch.remaining_qty > 0
    ).order_by(Batch.id).with_for_update()).all()
    for b in batches:
        qty = b.remaining_qty
        b.expired_qty = b.expired_qty + qty
        b.remaining_qty = 0
        b.status = BatchStatus.EXPIRED
        db.add(InventoryMovement(
            movement_type=MovementType.EXPIRY_WRITEOFF, direction=Direction.OUT, product_id=b.product_id,
            batch_id=b.id, supply_id=b.supply_id, quantity_delta=-qty, balance_after_batch=0,
            reason="Истёк срок годности", created_at=now))
        if not _alert_exists(db, b.id, AlertLevel.EXPIRED):
            db.add(ExpiryAlert(batch_id=b.id, alert_level=AlertLevel.EXPIRED, triggered_at=now))
        emit(db, "batch.expired", {"batch_id": b.id, "batch_code": b.code, "product_id": b.product_id,
                                   "product_name": b.product.name, "unit": b.product.unit,
                                   "expired_qty": qty, "expires_at": b.expires_at})
    if batches:
        emit(db, "stock.updated", {"reason": "expiry", "product_ids": sorted({b.product_id for b in batches}, key=str)})
    return len(batches)


def scan_alerts(db: Session, now: datetime) -> int:
    created = 0
    batches = db.scalars(select(Batch).where(
        Batch.status == BatchStatus.ACTIVE, Batch.expires_at > now, Batch.remaining_qty > 0)).all()
    for b in batches:
        fr = freshness(b, b.product, now)
        level = {"EXPIRING_SOON": AlertLevel.WARNING, "CRITICAL": AlertLevel.CRITICAL}.get(fr)
        if level is None or _alert_exists(db, b.id, level):
            continue
        db.add(ExpiryAlert(batch_id=b.id, alert_level=level, triggered_at=now))
        created += 1
        emit(db, "batch.expiring", {
            "batch_id": b.id, "batch_code": b.code, "product_id": b.product_id,
            "product_name": b.product.name, "unit": b.product.unit, "level": level,
            "freshness": fr, "remaining_qty": b.remaining_qty, "expires_at": b.expires_at,
            "remaining_ttl_seconds": ttl_seconds(b, now)})
    return created


def run_tick(db: Session) -> dict:
    now = clock.now()
    expired = expire_batches(db, now)
    alerts = scan_alerts(db, now)
    return {"expired": expired, "alerts": alerts}
