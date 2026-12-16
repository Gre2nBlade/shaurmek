from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.schemas import HotOfferOut, StoplistItem
from app.security import get_current_user
from app.services.hot_offers import compute_hot_offers
from app.services.stoplist import stoplist_items

router = APIRouter(tags=["Стоп-лист и меню"], dependencies=[Depends(get_current_user)])


@router.get("/stoplist", response_model=list[StoplistItem])
def stoplist(include_available: bool = Query(
        False, description="Добавить доступные блюда (in_stoplist=false, max_servings>0)"),
        db: Session = Depends(get_db)):
    return stoplist_items(db, clock.now(), include_available)


@router.get("/hot-offers", response_model=list[HotOfferOut])
def hot_offers(limit: int | None = Query(None, ge=1, le=50), db: Session = Depends(get_db)):
    return compute_hot_offers(db, clock.now(), limit)
