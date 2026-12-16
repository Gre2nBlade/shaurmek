from sqlalchemy.orm import Session

from app.events import bus


def emit(db: Session, type_: str, data: dict) -> None:
    db.info.setdefault("pending", []).append((type_, data))


def commit(db: Session, *, refresh: bool = True) -> None:
    pending = db.info.pop("pending", [])
    db.commit()
    for type_, data in pending:
        bus.publish(type_, data)
    if refresh:
        from app.services.derived import refresh_derived
        refresh_derived(db)
