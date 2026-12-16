import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import clock
from app.config import settings
from app.db import SessionLocal
from app.errors import AppError, app_error_handler
from app.routers import auth, catalog, events, insights, inventory, menu, orders, simulator, supplies
from app.seed import try_seed, try_seed_users
from app.services import expiry
from app.services.derived import refresh_derived
from app.services.uow import commit

log = logging.getLogger("shaurmek")


def _tick() -> None:
    with SessionLocal() as db:
        expiry.run_tick(db)
        commit(db)


async def ticker_loop() -> None:
    while True:
        try:
            await asyncio.to_thread(_tick)
        except Exception:
            log.exception("tick failed")
        await asyncio.sleep(settings.tick_interval_seconds)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(try_seed_users)
    if settings.seed_on_start:
        await asyncio.to_thread(try_seed)
    tasks = []
    if settings.background_workers:
        tasks = [asyncio.create_task(ticker_loop()), asyncio.create_task(simulator.simulator_loop())]
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="Шаурмек API", version="1.0.0", lifespan=lifespan,
              description="Учёт поставок и расходов, FEFO, стоп-лист и горячие предложения шаурменной")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origin_list, allow_methods=["*"],
                   allow_headers=["*"])
app.add_exception_handler(AppError, app_error_handler)

api = APIRouter(prefix=settings.api_prefix)
for r in (auth.router, supplies.router, inventory.router, catalog.products_router, catalog.dishes_router,
          orders.router, menu.router, insights.router, simulator.router, events.router):
    api.include_router(r)


@api.get("/health", tags=["Служебное"])
def health():
    return {"status": "ok", "time": clock.iso(clock.now())}


app.include_router(api)
