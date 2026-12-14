import random
import threading
from datetime import timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import clock
from app.models import Dish, Product
from app.schemas import (OrderItemIn, SimulatorConfig, SimulatorStatus, SimulatorStepResult,
                         SupplyIn, SupplyItemIn)
from app.services import expiry
from app.services.inventory import ZERO, available_by_product, create_supply
from app.services.orders import create_order
from app.services.uow import commit


class SimulatorState:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.running = False
        self.config = SimulatorConfig()
        self.rng = random.Random()
        self.steps = self.orders = self.rejected = self.supplies = 0
        self.last: SimulatorStepResult | None = None

    def reset(self) -> None:
        self.__init__()


state = SimulatorState()


def configure(cfg: SimulatorConfig) -> None:
    state.config = cfg
    state.rng = random.Random(cfg.seed)


def run_step(db: Session, step_minutes: float | None = None) -> SimulatorStepResult:
    cfg, rng = state.config, state.rng
    minutes = cfg.step_minutes if step_minutes is None else step_minutes
    if minutes > 0:
        clock.advance(timedelta(minutes=minutes))
    now = clock.now()

    expired = expiry.expire_batches(db, now)
    expiry.scan_alerts(db, now)
    commit(db, refresh=False)

    supplies = 0
    if cfg.supplies_enabled:
        avail = available_by_product(db, now)
        items = []
        for p in db.scalars(select(Product)):
            low = avail.get(p.id, ZERO) < p.min_stock_threshold * Decimal("1.5")
            if low and rng.random() < 0.6:
                qty = (p.min_stock_threshold * Decimal(str(rng.uniform(2.5, 3.5)))).to_integral_value()
                items.append(SupplyItemIn(product_id=p.id, quantity=max(qty, Decimal(1)),
                                          shelf_life_hours=p.default_shelf_life_hours * rng.uniform(0.8, 1.0)))
        if items:
            create_supply(db, SupplyIn(supplier_name="Эмулятор поставщика", items=items), now)
            commit(db, refresh=False)
            supplies = 1

    dishes = [d.id for d in db.scalars(select(Dish).where(Dish.is_active.is_(True)))]
    created = rejected = 0
    if dishes:
        for _ in range(rng.randint(cfg.orders_min, cfg.orders_max)):
            lines = [OrderItemIn(dish_id=rng.choice(dishes), quantity=rng.randint(1, 2))
                     for _ in range(rng.randint(1, 3))]
            res = create_order(db, lines, now)
            commit(db, refresh=False)
            rejected += res.rejected
            created += not res.rejected

    from app.services.derived import refresh_derived
    refresh_derived(db)

    result = SimulatorStepResult(advanced_minutes=minutes, orders_created=created, orders_rejected=rejected,
                                 supplies_created=supplies, batches_expired=expired, virtual_now=now)
    state.steps += 1
    state.orders += created
    state.rejected += rejected
    state.supplies += supplies
    state.last = result
    return result


def status() -> SimulatorStatus:
    return SimulatorStatus(running=state.running, config=state.config, steps_done=state.steps,
                           orders_created=state.orders, orders_rejected=state.rejected,
                           supplies_created=state.supplies, virtual_now=clock.now(),
                           time_offset_seconds=clock.offset_seconds(), last_step=state.last)
