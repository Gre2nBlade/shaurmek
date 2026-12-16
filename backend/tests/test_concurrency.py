import concurrent.futures as cf

import pytest

from app.db import engine
from tests.conftest import api

pytestmark = pytest.mark.skipif(engine.dialect.name != "postgresql", reason="нужен PostgreSQL")


def test_parallel_orders_never_oversell(client, mk):
    chicken = mk.product()
    mk.supply([(chicken, 1000, 48), (chicken, 500, 10)])
    dish = mk.dish("Шаурма", [(chicken, 150)])
    body = {"items": [{"dish_id": dish["id"], "quantity": 1}]}
    with cf.ThreadPoolExecutor(20) as ex:
        codes = list(ex.map(lambda _: client.post(api("/orders"), json=body).status_code, range(40)))
    assert codes.count(201) == 10 and codes.count(409) == 30
    batches = client.get(api("/inventory/batches"), params={"include_closed": True}).json()["items"]
    assert all(b["remaining_qty"] >= 0 for b in batches) and sum(b["remaining_qty"] for b in batches) == 0
