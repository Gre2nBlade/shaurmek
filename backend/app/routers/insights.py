from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.schemas import ForecastOut, ReorderSuggestion, ShortageAnalytics, WriteOffAnalytics
from app.services import insights

router = APIRouter(tags=["Закупки и аналитика"])

Period = Literal["hour", "shift", "day", "week"]


@router.get("/reorder-suggestions", response_model=list[ReorderSuggestion])
def reorder(window_hours: float = Query(24, gt=0, le=168), db: Session = Depends(get_db)):
    return insights.reorder_suggestions(db, clock.now(), window_hours)


@router.get("/analytics/write-offs", response_model=WriteOffAnalytics)
def write_offs(period: Period = "day", hours: float | None = Query(None, gt=0, le=720),
               db: Session = Depends(get_db)):
    return insights.writeoff_analytics(db, clock.now(), period, hours)


@router.get("/analytics/shortages", response_model=ShortageAnalytics)
def shortages(period: Period = "day", hours: float | None = Query(None, gt=0, le=720),
              db: Session = Depends(get_db)):
    return insights.shortage_analytics(db, clock.now(), period, hours)


@router.get("/analytics/forecast", response_model=ForecastOut)
def forecast(window_hours: float = Query(4, gt=0, le=24), db: Session = Depends(get_db)):
    return insights.forecast(db, clock.now(), window_hours)
