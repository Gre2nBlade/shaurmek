from tests.conftest import api


def test_login_success_and_invalid_credentials(anon_client):
    mgr = anon_client.post(api("/auth/login"), json={"username": "manager", "password": "manager123"})
    assert mgr.status_code == 200, mgr.text
    mgr_body = mgr.json()
    assert mgr_body["token_type"] == "bearer"
    assert mgr_body["user"]["username"] == "manager"
    assert mgr_body["user"]["role"] == "MANAGER"

    cash = anon_client.post(api("/auth/login"), json={"username": "CASHIER", "password": "cashier123"})
    assert cash.status_code == 200, cash.text
    assert cash.json()["user"]["role"] == "CASHIER"

    bad = anon_client.post(api("/auth/login"), json={"username": "manager", "password": "wrong"})
    assert bad.status_code == 401
    assert bad.json()["code"] == "INVALID_CREDENTIALS"


def test_unauthenticated_requests_rejected_except_health(anon_client):
    assert anon_client.get(api("/health")).status_code == 200
    for method, path in [
        ("GET", "/auth/me"),
        ("GET", "/products"),
        ("GET", "/orders"),
        ("GET", "/supplies"),
        ("GET", "/events"),
    ]:
        r = anon_client.request(method, api(path))
        assert r.status_code == 401, f"{method} {path} returned {r.status_code}"


def test_cashier_allowed_and_forbidden_routes(client, cashier_client, mk):
    chicken = mk.product()
    mk.supply([(chicken, 500, 48)])
    dish = mk.dish("Шаурма", [(chicken, 150)])

    assert cashier_client.get(api("/products")).status_code == 200
    assert cashier_client.get(api("/dishes")).status_code == 200
    assert cashier_client.get(api("/inventory/summary")).status_code == 200
    assert cashier_client.get(api("/inventory/batches")).status_code == 200
    assert cashier_client.get(api("/inventory/movements")).status_code == 200
    assert cashier_client.get(api("/stoplist")).status_code == 200
    assert cashier_client.get(api("/hot-offers")).status_code == 200
    assert cashier_client.get(api("/reorder-suggestions")).status_code == 200
    assert cashier_client.get(api("/orders")).status_code == 200

    order_resp = cashier_client.post(api("/orders"), json={"items": [{"dish_id": dish["id"], "quantity": 1}]})
    assert order_resp.status_code == 201, order_resp.text

    for method, path, payload in [
        ("GET", "/supplies", None),
        ("POST", "/supplies", {"items": [{"product_id": chicken["id"], "quantity": 10}]}),
        ("POST", "/inventory/write-off", {"product_id": chicken["id"], "quantity": 10, "reason": "Тест"}),
        ("POST", "/products", {
            "sku": "NEW-SKU", "name": "Соус", "category": "SAUCES", "unit": "ml",
            "default_shelf_life_hours": 24, "expiry_warning_hours": 6, "min_stock_threshold": 0,
        }),
        ("POST", "/dishes", {"name": "Новое", "price": 100, "ingredients": [{"product_id": chicken["id"], "quantity": 10}]}),
        ("GET", "/analytics/write-offs", None),
        ("GET", "/analytics/shortages", None),
        ("GET", "/analytics/forecast", None),
        ("GET", "/simulator/status", None),
        ("POST", "/simulator/start", None),
        ("GET", "/auth/users", None),
    ]:
        r = cashier_client.request(method, api(path), json=payload)
        assert r.status_code == 403, f"{method} {path} returned {r.status_code}"
        assert r.json()["code"] == "FORBIDDEN"


def test_manager_can_create_and_list_users(client, anon_client):
    users = client.get(api("/auth/users"))
    assert users.status_code == 200
    assert {u["username"] for u in users.json()} >= {"manager", "cashier"}

    created = client.post(api("/auth/users"), json={
        "username": "new_cashier",
        "full_name": "Иван Петров",
        "password": "secret",
        "role": "CASHIER",
    })
    assert created.status_code == 201, created.text
    assert created.json()["role"] == "CASHIER"

    dup = client.post(api("/auth/users"), json={
        "username": "new_cashier",
        "full_name": "Дубль",
        "password": "secret",
        "role": "CASHIER",
    })
    assert dup.status_code == 409
    assert dup.json()["code"] == "USERNAME_EXISTS"

    login = anon_client.post(api("/auth/login"), json={"username": "new_cashier", "password": "secret"})
    assert login.status_code == 200
    assert login.json()["user"]["full_name"] == "Иван Петров"


def test_change_and_reset_password(client, cashier_client, anon_client):
    wrong = cashier_client.post(api("/auth/change-password"), json={
        "current_password": "wrong",
        "new_password": "newpass123",
    })
    assert wrong.status_code == 400
    assert wrong.json()["code"] == "INVALID_PASSWORD"

    ok = cashier_client.post(api("/auth/change-password"), json={
        "current_password": "cashier123",
        "new_password": "newpass123",
    })
    assert ok.status_code == 200
    assert ok.json()["status"] == "ok"

    assert anon_client.post(api("/auth/login"), json={"username": "cashier", "password": "cashier123"}).status_code == 401
    assert anon_client.post(api("/auth/login"), json={"username": "cashier", "password": "newpass123"}).status_code == 200

    users = client.get(api("/auth/users")).json()
    cashier_id = next(u["id"] for u in users if u["username"] == "cashier")

    reset = client.patch(api(f"/auth/users/{cashier_id}/password"), json={"new_password": "resetpass123"})
    assert reset.status_code == 200
    assert reset.json()["status"] == "ok"
    assert anon_client.post(api("/auth/login"), json={"username": "cashier", "password": "resetpass123"}).status_code == 200


def test_profile_rename_and_employee_management(client, cashier_client, anon_client):
    renamed = cashier_client.patch(api("/auth/me"), json={"full_name": "Дмитрий Смирнов"})
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["full_name"] == "Дмитрий Смирнов"
    assert cashier_client.get(api("/auth/me")).json()["full_name"] == "Дмитрий Смирнов"

    users = client.get(api("/auth/users")).json()
    manager_id = next(u["id"] for u in users if u["username"] == "manager")
    cashier_id = next(u["id"] for u in users if u["username"] == "cashier")

    assert cashier_client.patch(api(f"/auth/users/{cashier_id}"), json={"full_name": "Хак"}).status_code == 403
    assert cashier_client.delete(api(f"/auth/users/{cashier_id}")).status_code == 403

    updated = client.patch(api(f"/auth/users/{cashier_id}"), json={
        "full_name": "Дмитрий Старший",
        "role": "MANAGER",
    })
    assert updated.status_code == 200, updated.text
    assert updated.json()["full_name"] == "Дмитрий Старший"
    assert updated.json()["role"] == "MANAGER"

    self_del = client.delete(api(f"/auth/users/{manager_id}"))
    assert self_del.status_code == 400
    assert self_del.json()["code"] == "CANNOT_DELETE_SELF"

    temp = client.post(api("/auth/users"), json={
        "username": "temp_staff",
        "full_name": "Временный Кассир",
        "password": "temp123",
        "role": "CASHIER",
    }).json()
    deleted = client.delete(api(f"/auth/users/{temp['id']}"))
    assert deleted.status_code == 200
    assert deleted.json()["status"] == "ok"
    assert anon_client.post(api("/auth/login"), json={"username": "temp_staff", "password": "temp123"}).status_code == 401
