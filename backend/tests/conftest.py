import os

os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ["SEED_ON_START"] = "false"
os.environ["BACKGROUND_WORKERS"] = "false"

import pytest
from fastapi.testclient import TestClient

from app import clock
from app.db import Base, SessionLocal, engine
from app.main import app
from app.seed import seed_demo
from app.services import derived, simulator


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    clock.reset()
    derived.reset_snapshots()
    simulator.state.reset()
    yield


def api(path: str) -> str:
    return "/api/v1" + path


def _login_headers(c: TestClient, username: str, password: str) -> dict[str, str]:
    resp = c.post(api("/auth/login"), json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
def anon_client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def client():
    with TestClient(app) as c:
        c.headers.update(_login_headers(c, "manager", "manager123"))
        yield c


@pytest.fixture
def cashier_client():
    with TestClient(app) as c:
        c.headers.update(_login_headers(c, "cashier", "cashier123"))
        yield c


@pytest.fixture
def seeded(client):
    with SessionLocal() as db:
        seed_demo(db)
    return client


@pytest.fixture
def mk(client):
    class Maker:
        def product(self, name="Курица", unit="g", shelf=48, warn=12, min_stock=0, sku=None):
            r = client.post(api("/products"), json={
                "sku": sku or name, "name": name, "category": "MEAT", "unit": unit,
                "default_shelf_life_hours": shelf, "expiry_warning_hours": warn, "min_stock_threshold": min_stock})
            assert r.status_code == 201, r.text
            return r.json()

        def dish(self, name, recipe, price=100):
            r = client.post(api("/dishes"), json={
                "name": name, "price": price,
                "ingredients": [{"product_id": p["id"], "quantity": q} for p, q in recipe]})
            assert r.status_code == 201, r.text
            return r.json()

        def supply(self, items, **kw):
            r = client.post(api("/supplies"), json={"items": [
                {"product_id": p["id"], "quantity": q, **({"shelf_life_hours": h} if h else {})}
                for p, q, h in items], **kw})
            assert r.status_code == 201, r.text
            return r.json()

    return Maker()
