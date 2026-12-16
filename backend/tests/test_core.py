from decimal import Decimal

from app import clock
from app.db import SessionLocal
from app.events import bus
from app.models import Batch, InventoryMovement
from sqlalchemy import func, select

from tests.conftest import api


def stock(client, product):
    row = next(r for r in client.get(api("/inventory/summary")).json() if r["product_id"] == product["id"])
    return row


def test_supply_creates_batches_and_ledger(client, mk):
    chicken = mk.product()
    s = mk.supply([(chicken, 1000, 24), (chicken, 500, 48)], supply_number="SUP-1")
    assert s["supply_number"] == "SUP-1" and len(s["items"]) == 2
    movs = client.get(api("/inventory/movements")).json()
    assert movs["total"] == 2 and {m["movement_type"] for m in movs["items"]} == {"SUPPLY_IN"}
    assert stock(client, chicken)["available_qty"] == 1500
    dup = client.post(api("/supplies"), json={"supply_number": "SUP-1", "items": [
        {"product_id": chicken["id"], "quantity": 1}]})
    assert dup.status_code == 409 and dup.json()["code"] == "SUPPLY_NUMBER_EXISTS"


def test_fefo_splits_across_batches_earliest_first(client, mk):
    chicken = mk.product()
    late = mk.supply([(chicken, 1000, 48)])["items"][0]
    early = mk.supply([(chicken, 200, 10)])["items"][0]
    dish = mk.dish("Шаурма", [(chicken, 150)])
    r = client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 2}]})
    assert r.status_code == 201, r.text
    alloc = r.json()["consumption"][0]["batches"]
    assert [a["batch_id"] for a in alloc] == [early["batch_id"], late["batch_id"]]
    assert [a["quantity"] for a in alloc] == [200, 100]
    batches = {b["id"]: b for b in client.get(api("/inventory/batches"), params={"include_closed": True}).json()["items"]}
    assert batches[early["batch_id"]]["status"] == "DEPLETED" and batches[late["batch_id"]]["remaining_qty"] == 900


def test_insufficient_stock_returns_409_with_shortages_and_no_writeoff(client, mk):
    chicken, lavash = mk.product("Курица"), mk.product("Лаваш", unit="pcs")
    mk.supply([(chicken, 100, None), (lavash, 10, None)])
    dish = mk.dish("Шаурма", [(chicken, 150), (lavash, 1)])
    r = client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
    assert r.status_code == 409
    body = r.json()
    assert body["code"] == "INSUFFICIENT_STOCK"
    assert body["shortages"] == [{"product_id": chicken["id"], "name": "Курица", "unit": "g",
                                  "required_qty": 150, "available_qty": 100, "shortage_qty": 50}]
    assert stock(client, chicken)["available_qty"] == 100
    rejected = client.get(api("/orders"), params={"status": "REJECTED"}).json()
    assert rejected["total"] == 1 and rejected["items"][0]["shortages"][0]["shortage_qty"] == 50


def test_stoplist_reacts_to_orders_and_supplies(client, mk):
    chicken = mk.product()
    mk.supply([(chicken, 150, None)])
    dish = mk.dish("Шаурма", [(chicken, 150)])
    assert client.get(api("/stoplist")).json() == []
    client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
    sl = client.get(api("/stoplist")).json()
    assert len(sl) == 1 and sl[0]["max_servings"] == 0 and sl[0]["missing"][0]["shortage_qty"] == 150
    mk.supply([(chicken, 300, None)])
    assert client.get(api("/stoplist")).json() == []
    menu = client.get(api("/stoplist"), params={"include_available": True}).json()
    assert menu[0]["max_servings"] == 2 and not menu[0]["in_stoplist"]


def test_expiry_worker_writes_off_and_ledger_invariant(client, mk):
    from datetime import timedelta
    from app.services import expiry
    from app.services.uow import commit

    chicken = mk.product()
    batch = mk.supply([(chicken, 1000, 2)])["items"][0]
    mk.supply([(chicken, 500, 48)])
    clock.advance(timedelta(hours=3))
    with SessionLocal() as db:
        expiry.run_tick(db)
        commit(db)
    b = next(x for x in client.get(api("/inventory/batches"), params={"include_closed": True}).json()["items"]
             if x["id"] == batch["batch_id"])
    assert b["status"] == "EXPIRED" and b["remaining_qty"] == 0 and b["expired_qty"] == 1000
    assert stock(client, chicken)["available_qty"] == 500
    mv = client.get(api("/inventory/movements"), params={"movement_type": "EXPIRY_WRITEOFF"}).json()
    assert mv["total"] == 1 and mv["items"][0]["quantity_delta"] == -1000
    with SessionLocal() as db:
        for bid, remaining in db.execute(select(Batch.id, Batch.remaining_qty)):
            total = db.scalar(select(func.sum(InventoryMovement.quantity_delta)).where(InventoryMovement.batch_id == bid))
            assert Decimal(str(total)) == remaining


def test_expired_batch_not_usable_in_orders(client, mk):
    from datetime import timedelta
    chicken = mk.product()
    mk.supply([(chicken, 1000, 1)])
    dish = mk.dish("Шаурма", [(chicken, 100)])
    clock.advance(timedelta(hours=2))
    r = client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
    assert r.status_code == 409 and r.json()["shortages"][0]["available_qty"] == 0


def test_manual_writeoff_by_batch_and_by_product(client, mk):
    chicken = mk.product()
    b1 = mk.supply([(chicken, 300, 10)])["items"][0]
    mk.supply([(chicken, 300, 48)])
    r = client.post(api("/inventory/write-off"), json={"batch_id": b1["batch_id"], "quantity": 100, "reason": "брак"})
    assert r.status_code == 201 and r.json()["total_written_off"] == 100
    r = client.post(api("/inventory/write-off"), json={"product_id": chicken["id"], "quantity": 250, "reason": "порча"})
    assert r.status_code == 201 and len(r.json()["movements"]) == 2
    assert stock(client, chicken)["available_qty"] == 250
    assert client.post(api("/inventory/write-off"), json={"product_id": chicken["id"], "quantity": 999,
                                                          "reason": "x"}).status_code == 409
    assert client.post(api("/inventory/write-off"), json={"reason": "x"}).status_code == 422


def test_hot_offers_rank_and_explain(client, mk):
    chicken, cabbage = mk.product("Курица"), mk.product("Капуста", warn=6)
    mk.supply([(chicken, 5000, 3), (cabbage, 5000, 48)])
    soon = mk.dish("Куриная", [(chicken, 150)])
    mk.dish("Капустная", [(cabbage, 100)])
    offers = client.get(api("/hot-offers")).json()
    assert [o["name"] for o in offers] == ["Куриная"]
    o = offers[0]
    assert 0 < o["priority"] <= 100 and o["dish_id"] == soon["id"]
    assert "Курица: партия #B-" in o["reasons"][0] and "истекает через" in o["reasons"][0]
    assert o["at_risk"][0]["remaining_ttl_seconds"] > 0
    client.post(api("/inventory/write-off"), json={"product_id": chicken["id"], "quantity": 5000, "reason": "x"})
    assert client.get(api("/hot-offers")).json() == []


def test_dish_patch_replaces_recipe_and_validates(client, mk):
    a, b = mk.product("A"), mk.product("B")
    d = mk.dish("D", [(a, 10)])
    r = client.patch(api(f"/dishes/{d['id']}"), json={"ingredients": [{"product_id": b["id"], "quantity": 5}], "price": 150})
    assert r.status_code == 200 and [i["product_id"] for i in r.json()["ingredients"]] == [b["id"]]
    assert r.json()["price"] == 150
    assert client.post(api("/dishes"), json={"name": "X", "price": 1, "ingredients": [
        {"product_id": a["id"], "quantity": 1}, {"product_id": a["id"], "quantity": 2}]}).status_code == 422


def test_analytics_reorder_forecast(client, mk):
    chicken = mk.product(min_stock=1000)
    mk.supply([(chicken, 1200, 48)])
    dish = mk.dish("Шаурма", [(chicken, 150)])
    for _ in range(4):
        client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
    client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 5}]})
    sh = client.get(api("/analytics/shortages")).json()
    assert sh["rejected_orders"] == 1 and sh["items"][0]["rejections"] == 1
    assert sh["items"][0]["total_shortage_qty"] == 150
    reorder = client.get(api("/reorder-suggestions")).json()
    assert reorder[0]["name"] == "Курица" and reorder[0]["recommended_qty"] > 0
    fc = client.get(api("/analytics/forecast")).json()
    ing = fc["ingredients"][0]
    assert ing["consumption_per_hour"] > 0 and ing["hours_until_stockout"] is not None
    assert fc["dishes"][0]["limiting_product_name"] == "Курица"
    mk.supply([(chicken, 100, 1)])
    clock.advance(__import__("datetime").timedelta(hours=2))
    wo = client.get(api("/analytics/write-offs")).json()
    assert wo["period"] == "day" and "items" in wo


def test_forecast_accounts_for_expiry():
    from app.services.insights import stockout_hours
    from types import SimpleNamespace as NS
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    batches = [NS(expires_at=now + timedelta(hours=2), remaining_qty=Decimal(1000)),
               NS(expires_at=now + timedelta(hours=48), remaining_qty=Decimal(100))]
    hours, limited = stockout_hours(batches, Decimal(100), now)
    assert limited and abs(hours - 3.0) < 1e-6


def test_seed_and_simulator_step(seeded):
    c = seeded
    assert len(c.get(api("/dishes")).json()) == 6
    assert len(c.get(api("/hot-offers")).json()) > 0
    assert any(b["freshness"] in ("EXPIRING_SOON", "CRITICAL") for b in c.get(api("/inventory/batches")).json()["items"])
    c.post(api("/simulator/start"), json={"step_minutes": 60, "seed": 1, "orders_min": 3, "orders_max": 6})
    st = c.post(api("/simulator/stop")).json()
    assert st["running"] is False
    for _ in range(10):
        res = c.post(api("/simulator/step"))
        assert res.status_code == 200 and res.json()["advanced_minutes"] == 60
    s = c.get(api("/simulator/status")).json()
    assert s["steps_done"] == 10 and s["time_offset_seconds"] == 36000
    assert s["orders_created"] + s["orders_rejected"] > 0
    assert c.get(api("/inventory/movements"), params={"movement_type": "EXPIRY_WRITEOFF"}).json()["total"] > 0


def test_events_published_on_commit(client, mk):
    import asyncio

    async def scenario():
        q = bus.subscribe()
        chicken = await asyncio.to_thread(mk.product)
        await asyncio.to_thread(mk.supply, [(chicken, 100, None)])
        dish = await asyncio.to_thread(mk.dish, "Д", [(chicken, 150)])
        await asyncio.to_thread(client.post, api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
        await asyncio.sleep(0.05)
        types = []
        while not q.empty():
            types.append(q.get_nowait()[0])
        bus.unsubscribe(q)
        return types

    types = asyncio.run(scenario())
    assert {"stock.updated", "stoplist.updated", "order.rejected"} <= set(types)


def test_cors_and_health(client):
    r = client.options(api("/health"), headers={"Origin": "http://localhost:5173",
                                               "Access-Control-Request-Method": "GET"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert client.get(api("/health")).json()["status"] == "ok"
    assert client.get("/openapi.json").status_code == 200
