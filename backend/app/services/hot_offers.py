from collections import defaultdict
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Product, Unit
from app.services.inventory import ZERO, available_by_product, load_eligible, ttl_seconds
from app.services.stoplist import compute_availability

RISK_HORIZON_HOURS = 24
W_URGENCY, W_VOLUME, W_USAGE, W_LIMITED = 0.40, 0.25, 0.20, 0.15
VOLUME_SATURATION_PORTIONS = 40
LIMITED_SCORE = {1: 1.0, 2: 0.6, 3: 0.3}
UNIT_RU = {Unit.G: "г", Unit.ML: "мл", Unit.PCS: "шт"}


def fmt_qty(v: Decimal) -> str:
    v = Decimal(v).quantize(Decimal("0.1")).normalize()
    return f"{v:f}"


def fmt_ttl(seconds: int) -> str:
    minutes = max(seconds, 0) // 60
    h, m = divmod(minutes, 60)
    if h and m:
        return f"{h} ч {m} мин"
    return f"{h} ч" if h else f"{m} мин"


def _dishes_word(n: int) -> str:
    return "блюде" if n == 1 else "блюдах"


def compute_hot_offers(db: Session, now: datetime, limit: int | None = None) -> list[dict]:
    avail = available_by_product(db, now)
    availability = [a for a in compute_availability(db, now, avail) if a.max_servings >= 1]
    if not availability:
        return []
    products: dict = {p.id: p for p in db.scalars(select(Product))}
    batches = load_eligible(db, now)

    usage_qty: dict = defaultdict(list)
    for a in compute_availability(db, now, avail):
        for ing in a.dish.ingredients:
            usage_qty[ing.product_id].append(ing.quantity)

    risky: dict = {}
    for pid, bl in batches.items():
        p = products[pid]
        horizon_s = max(p.expiry_warning_hours, RISK_HORIZON_HOURS) * 3600
        rb = [b for b in bl if ttl_seconds(b, now) < horizon_s]
        if rb:
            risky[pid] = (rb, horizon_s)

    offers = []
    for a in availability:
        best = 0.0
        reasons: list[tuple[float, list[str]]] = []
        at_risk = []
        for ing in a.dish.ingredients:
            if ing.product_id not in risky:
                continue
            rb, horizon_s = risky[ing.product_id]
            p = products[ing.product_id]
            nearest = rb[0]
            ttl = ttl_seconds(nearest, now)
            at_risk_qty = sum((b.remaining_qty for b in rb), ZERO)
            urgency = 1 - min(max(ttl / horizon_s, 0), 1)
            volume = min(1.0, float(at_risk_qty / ing.quantity) / VOLUME_SATURATION_PORTIONS)
            usage = float(ing.quantity / max(usage_qty[ing.product_id]))
            n_dishes = len(usage_qty[ing.product_id])
            limited = LIMITED_SCORE.get(n_dishes, 0.0)
            score = 100 * (W_URGENCY * urgency + W_VOLUME * volume + W_USAGE * usage + W_LIMITED * limited)
            unit = UNIT_RU[p.unit]
            lines = [f"{p.name}: партия #{nearest.code} истекает через {fmt_ttl(ttl)} "
                     f"(остаток {fmt_qty(nearest.remaining_qty)} {unit}, расход {fmt_qty(ing.quantity)} {unit}/порц.)"]
            if n_dishes <= 2:
                lines.append(f"{p.name} используется всего в {n_dishes} {_dishes_word(n_dishes)} меню")
            reasons.append((score, lines))
            at_risk.append({"product_id": p.id, "product_name": p.name, "unit": p.unit,
                            "batch_id": nearest.id, "batch_code": nearest.code,
                            "expires_at": nearest.expires_at, "remaining_ttl_seconds": max(ttl, 0),
                            "remaining_qty": nearest.remaining_qty, "recipe_qty": ing.quantity})
            best = max(best, score)
        if not reasons:
            continue
        priority = min(100.0, best + min(10.0, 3.0 * (len(reasons) - 1)))
        reasons.sort(key=lambda r: -r[0])
        offers.append({"dish_id": a.dish.id, "name": a.dish.name, "price": a.dish.price,
                       "priority": round(priority, 1), "max_servings": a.max_servings,
                       "reasons": [line for _, ls in reasons for line in ls],
                       "at_risk": sorted(at_risk, key=lambda x: x["remaining_ttl_seconds"])})
    offers.sort(key=lambda o: (-o["priority"], o["name"]))
    return offers[:limit] if limit else offers
