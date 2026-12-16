from collections import defaultdict
from datetime import datetime, timedelta
from decimal import ROUND_CEILING, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (Dish, InventoryMovement, MovementType, Order, OrderStatus, Product)
from app.services.inventory import ZERO, available_by_product, dec, load_eligible
from app.services.stoplist import compute_availability

PERIOD_HOURS = {"hour": 1.0, "shift": 8.0, "day": 24.0, "week": 168.0}
REORDER_HORIZON_HOURS = 12.0
SAFETY_FACTOR = Decimal("1.2")


def window_hours(period: str, hours: float | None) -> float:
    return hours if hours else PERIOD_HOURS[period]


def consumption_rates(db: Session, now: datetime, window_h: float) -> dict:
    start = now - timedelta(hours=window_h)
    first = db.scalar(select(func.min(InventoryMovement.created_at)))
    elapsed = (now - first).total_seconds() / 3600 if first else window_h
    effective = max(min(window_h, elapsed), 0.25)
    start = max(start, now - timedelta(hours=effective))
    rows = db.execute(
        select(InventoryMovement.product_id, func.sum(InventoryMovement.quantity_delta))
        .where(InventoryMovement.movement_type == MovementType.ORDER_OUT,
               InventoryMovement.created_at > start, InventoryMovement.created_at <= now)
        .group_by(InventoryMovement.product_id))
    return {pid: -dec(total) / Decimal(str(effective)) for pid, total in rows}


def reorder_suggestions(db: Session, now: datetime, window_h: float = 24.0) -> list[dict]:
    products = list(db.scalars(select(Product).order_by(Product.name)))
    avail = available_by_product(db, now)
    rates = consumption_rates(db, now, window_h)
    availability = compute_availability(db, now, avail)
    horizon = Decimal(str(REORDER_HORIZON_HOURS))
    out = []
    for p in products:
        a = avail.get(p.id, ZERO)
        rate = rates.get(p.id, ZERO)
        hours_left = float(a / rate) if rate > 0 else None
        low = a <= p.min_stock_threshold
        if not (low or (hours_left is not None and hours_left < REORDER_HORIZON_HOURS)):
            continue
        target = rate * horizon * SAFETY_FACTOR + p.min_stock_threshold
        recommended = max(target - a, ZERO).to_integral_value(rounding=ROUND_CEILING)
        blocked, risk = [], []
        for av in availability:
            uses = any(i.product_id == p.id for i in av.dish.ingredients)
            if not uses:
                continue
            if any(m["product_id"] == p.id for m in av.missing):
                blocked.append(av.dish.name)
            elif hours_left is not None and hours_left < REORDER_HORIZON_HOURS:
                risk.append(av.dish.name)
        out.append({"product_id": p.id, "name": p.name, "unit": p.unit, "available_qty": a,
                    "min_stock_threshold": p.min_stock_threshold,
                    "stock_ratio": float(a / p.min_stock_threshold) if p.min_stock_threshold > 0 else None,
                    "consumption_per_hour": rate, "hours_until_stockout": hours_left,
                    "blocked_dishes": blocked, "at_risk_dishes": risk,
                    "target_stock": target.quantize(Decimal("0.001")), "recommended_qty": recommended})
    out.sort(key=lambda x: (-len(x["blocked_dishes"]), x["stock_ratio"] if x["stock_ratio"] is not None else 9e9))
    return out


def writeoff_analytics(db: Session, now: datetime, period: str, hours: float | None) -> dict:
    wh = window_hours(period, hours)
    start = now - timedelta(hours=wh)
    rows = db.execute(
        select(InventoryMovement.product_id, InventoryMovement.movement_type,
               func.sum(InventoryMovement.quantity_delta))
        .where(InventoryMovement.created_at > start, InventoryMovement.created_at <= now,
               InventoryMovement.movement_type.in_([MovementType.SUPPLY_IN, MovementType.EXPIRY_WRITEOFF,
                                                    MovementType.MANUAL_WRITEOFF]))
        .group_by(InventoryMovement.product_id, InventoryMovement.movement_type))
    agg: dict = defaultdict(lambda: {"in": ZERO, "exp": ZERO, "man": ZERO})
    for pid, mt, total in rows:
        key = {MovementType.SUPPLY_IN: "in", MovementType.EXPIRY_WRITEOFF: "exp",
               MovementType.MANUAL_WRITEOFF: "man"}[mt]
        agg[pid][key] = abs(dec(total))
    products = {p.id: p for p in db.scalars(select(Product))}

    def pct(part: Decimal, whole: Decimal):
        return round(float(part / whole * 100), 1) if whole > 0 else None

    items = []
    for pid, v in agg.items():
        lost = v["exp"] + v["man"]
        if v["in"] == 0 and lost == 0:
            continue
        p = products[pid]
        items.append({"product_id": pid, "name": p.name, "unit": p.unit, "received_qty": v["in"],
                      "expiry_written_off_qty": v["exp"], "manual_written_off_qty": v["man"],
                      "total_written_off_qty": lost, "written_off_percent": pct(lost, v["in"])})
    items.sort(key=lambda i: -i["total_written_off_qty"])
    tin = sum((v["in"] for v in agg.values()), ZERO)
    texp = sum((v["exp"] for v in agg.values()), ZERO)
    tman = sum((v["man"] for v in agg.values()), ZERO)
    return {"period": period if not hours else "custom", "window_hours": wh, "date_from": start, "date_to": now,
            "total_received_qty": tin, "total_expiry_qty": texp, "total_manual_qty": tman,
            "expiry_percent": pct(texp, tin), "manual_percent": pct(tman, tin),
            "items": items, "top_losses": [i for i in items if i["total_written_off_qty"] > 0][:5]}


def shortage_analytics(db: Session, now: datetime, period: str, hours: float | None) -> dict:
    wh = window_hours(period, hours)
    start = now - timedelta(hours=wh)
    orders = list(db.scalars(select(Order).where(Order.created_at > start, Order.created_at <= now)))
    products = {p.id: p for p in db.scalars(select(Product))}
    avail = available_by_product(db, now)
    stat: dict = defaultdict(lambda: {"n": 0, "qty": ZERO, "last": None})
    rejected = 0
    for o in orders:
        if o.status != OrderStatus.REJECTED:
            continue
        rejected += 1
        for s in (o.rejection_reason or {}).get("shortages", []):
            import uuid as _u
            pid = _u.UUID(s["product_id"])
            st = stat[pid]
            st["n"] += 1
            st["qty"] += dec(s["shortage_qty"])
            st["last"] = max(st["last"], o.created_at) if st["last"] else o.created_at
    items = []
    for pid, st in stat.items():
        p = products.get(pid)
        if not p:
            continue
        a = avail.get(pid, ZERO)
        items.append({"product_id": pid, "name": p.name, "unit": p.unit, "rejections": st["n"],
                      "total_shortage_qty": st["qty"], "last_rejected_at": st["last"],
                      "available_qty": a, "in_deficit_now": a <= p.min_stock_threshold})
    items.sort(key=lambda i: (-i["rejections"], -i["total_shortage_qty"]))
    return {"period": period if not hours else "custom", "window_hours": wh,
            "rejected_orders": rejected, "total_orders": len(orders), "items": items}


def stockout_hours(batches: list, rate: Decimal, now: datetime) -> tuple[float, bool]:
    if not batches:
        return 0.0, False
    ttls = [(b.expires_at - now).total_seconds() / 3600 for b in batches]
    if rate <= 0:
        return max(ttls), True
    r = float(rate)
    t, limited = 0.0, False
    for b, ttl in zip(batches, ttls):
        if t >= ttl:
            limited = True
            continue
        dur = float(b.remaining_qty) / r
        if t + dur > ttl:
            t, limited = ttl, True
        else:
            t += dur
    return t, limited


def forecast(db: Session, now: datetime, window_h: float = 4.0) -> dict:
    products = {p.id: p for p in db.scalars(select(Product))}
    avail = available_by_product(db, now)
    rates = consumption_rates(db, now, window_h)
    batches = load_eligible(db, now)
    ing_rows, hours_by_pid = [], {}
    for pid, p in products.items():
        a = avail.get(pid, ZERO)
        rate = rates.get(pid, ZERO)
        if a == 0 and rate == 0:
            continue
        h, limited = stockout_hours(batches.get(pid, []), rate, now)
        by_qty = float(a / rate) if rate > 0 else None
        limited = limited and (by_qty is None or h < by_qty - 1e-6)
        hours_by_pid[pid] = h
        ing_rows.append({"product_id": pid, "name": p.name, "unit": p.unit, "available_qty": a,
                         "consumption_per_hour": rate, "hours_until_stockout_by_qty": by_qty,
                         "hours_until_stockout": round(h, 2), "stockout_at": now + timedelta(hours=h),
                         "limited_by_expiry": limited})
    ing_rows.sort(key=lambda r: r["hours_until_stockout"])

    dish_rows = []
    for av in compute_availability(db, now, avail):
        if av.in_stoplist:
            dish_rows.append({"dish_id": av.dish.id, "name": av.dish.name, "currently_in_stoplist": True,
                              "hours_until_stoplist": 0.0, "stoplist_at": now,
                              "limiting_product_id": av.missing[0]["product_id"] if av.missing else None,
                              "limiting_product_name": av.missing[0]["name"] if av.missing else None})
            continue
        worst_pid, worst_h = None, None
        for ing in av.dish.ingredients:
            h = hours_by_pid.get(ing.product_id)
            if h is not None and (worst_h is None or h < worst_h):
                worst_pid, worst_h = ing.product_id, h
        dish_rows.append({"dish_id": av.dish.id, "name": av.dish.name, "currently_in_stoplist": False,
                          "hours_until_stoplist": round(worst_h, 2) if worst_h is not None else None,
                          "stoplist_at": now + timedelta(hours=worst_h) if worst_h is not None else None,
                          "limiting_product_id": worst_pid,
                          "limiting_product_name": products[worst_pid].name if worst_pid else None})
    dish_rows.sort(key=lambda r: (r["hours_until_stoplist"] is None, r["hours_until_stoplist"] or 0))
    return {"generated_at": now, "window_hours": window_h, "ingredients": ing_rows, "dishes": dish_rows}
