import math
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Dish
from app.services.inventory import ZERO, available_by_product


@dataclass
class DishAvailability:
    dish: Dish
    max_servings: int
    missing: list[dict] = field(default_factory=list)

    @property
    def in_stoplist(self) -> bool:
        return self.max_servings <= 0


def compute_availability(db: Session, now: datetime, avail: dict | None = None,
                         only_active: bool = True) -> list[DishAvailability]:
    avail = available_by_product(db, now) if avail is None else avail
    q = select(Dish).order_by(Dish.name)
    if only_active:
        q = q.where(Dish.is_active.is_(True))
    result = []
    for dish in db.scalars(q):
        servings: int | None = None
        missing = []
        for ing in dish.ingredients:
            have = avail.get(ing.product_id, ZERO)
            n = math.floor(have / ing.quantity)
            servings = n if servings is None else min(servings, n)
            if have < ing.quantity:
                missing.append({"product_id": ing.product_id, "name": ing.product.name,
                                "unit": ing.product.unit, "required_qty": ing.quantity,
                                "available_qty": have, "shortage_qty": ing.quantity - have})
        result.append(DishAvailability(dish, max(servings or 0, 0), missing))
    return result


def availability_out(a: DishAvailability) -> dict:
    return {"dish_id": a.dish.id, "name": a.dish.name, "price": a.dish.price,
            "max_servings": a.max_servings, "in_stoplist": a.in_stoplist, "missing": a.missing}


def stoplist_items(db: Session, now: datetime, include_available: bool = False) -> list[dict]:
    items = compute_availability(db, now)
    return [availability_out(a) for a in items if include_available or a.in_stoplist]
