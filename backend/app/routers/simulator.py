import asyncio

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import SessionLocal, get_db
from app.schemas import SimulatorConfig, SimulatorStatus, SimulatorStepIn, SimulatorStepResult
from app.security import require_manager
from app.services import simulator as sim

router = APIRouter(prefix="/simulator", tags=["Симулятор событий"], dependencies=[Depends(require_manager)])


@router.get("/status", response_model=SimulatorStatus)
def get_status():
    return sim.status()


@router.post("/start", response_model=SimulatorStatus)
def start(cfg: SimulatorConfig | None = None):
    sim.configure(cfg or sim.state.config)
    sim.state.running = True
    return sim.status()


@router.post("/stop", response_model=SimulatorStatus)
def stop():
    sim.state.running = False
    return sim.status()


@router.post("/step", response_model=SimulatorStepResult)
def step(body: SimulatorStepIn | None = None, db: Session = Depends(get_db)):
    with sim.state.lock:
        return sim.run_step(db, body.step_minutes if body else None)


async def simulator_loop() -> None:
    while True:
        if sim.state.running:
            def _run():
                with SessionLocal() as db, sim.state.lock:
                    sim.run_step(db)
            try:
                await asyncio.to_thread(_run)
            except Exception:
                import logging
                logging.getLogger("simulator").exception("simulator step failed")
            await asyncio.sleep(sim.state.config.interval_seconds)
        else:
            await asyncio.sleep(0.25)
