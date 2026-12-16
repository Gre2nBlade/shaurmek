# API и конфигурация Backend «Шаурмек»

FastAPI + SQLAlchemy 2 + Alembic. Основная БД – PostgreSQL 16, для быстрого локального старта поддерживается SQLite.
Реализует [docs/TECH_SPEC.md](TECH_SPEC.md): JWT-авторизацию по ролям, журнал движений (ledger), партии и FEFO, автосписание просрочки, стоп-лист, «Горячие предложения», рекомендации закупок, аналитику, прогноз, SSE и эмулятор событий.

---

## Переменные окружения

Настройка выполняется через `backend/.env` (шаблон – [backend/.env.example](../backend/.env.example)) или через `docker-compose.yml`:

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./shaurmek.db` | `postgresql+psycopg://user:pass@host:5432/db` |
| `CORS_ORIGINS` | `http://localhost:5173` | Разрешённые origin'ы через запятую |
| `SEED_ON_START` | `true` | Загрузить стартовые 18 продуктов, 6 блюд и 3 поставки в пустую БД (отключается независимо от симулятора) |
| `BACKGROUND_WORKERS` | `true` | Фоновый воркер автосписания просрочки и цикл эмулятора |
| `TICK_INTERVAL_SECONDS` | `30` | Период воркера просрочки (в секундах) |
| `JWT_SECRET` | `shaurmek-dev-secret-change-in-prod` | Секретный ключ подписи JWT (HS256) |
| `JWT_EXPIRE_MINUTES` | `720` | Время жизни токена доступа в минутах |
| `DEFAULT_MANAGER_PASSWORD` | `manager123` | Начальный пароль для `DEFAULT_MANAGER_USERNAME` (`manager`) при первом старте |
| `DEFAULT_CASHIER_PASSWORD` | `cashier123` | Начальный пароль для `DEFAULT_CASHIER_USERNAME` (`cashier`) при первом старте |

> Примечание: UI-панель симулятора на фронтенде отключается через `VITE_ENABLE_SIMULATOR=false`, карточки быстрого входа с демо-паролями на экране входа – через `VITE_ENABLE_DEMO_LOGIN=false`, а стартовый набор данных в пустой БД – через `SEED_ON_START=false`. Учётные записи по умолчанию создаются при старте автоматически, если таблица `users` пуста.

---

## Авторизация и роли (`/api/v1/auth`)

Используется Bearer JWT (`HS256`). Для SSE (`GET /api/v1/events`) токен передаётся в query-параметре `?token=<jwt>` (или через заголовок `Authorization: Bearer <jwt>`).

Учётные записи по умолчанию (логины и пароли настраиваются через `DEFAULT_*` в `.env`):
- **Управляющий (`MANAGER`)**: `manager` (`manager123`, Анна Соколова)
- **Кассир (`CASHIER`)**: `cashier` (`cashier123`, Дмитрий Орлов)

### Эндпоинты авторизации
- `POST /api/v1/auth/login` – вход по `{ username, password }`, возвращает `{ access_token, token_type, user }`.
- `GET /api/v1/auth/me` – профиль текущего пользователя по Bearer-токену.
- `PATCH /api/v1/auth/me` – изменение своего имени `{ full_name }`.
- `POST /api/v1/auth/change-password` – смена собственного пароля `{ current_password, new_password }` (для любого авторизованного пользователя).
- `GET /api/v1/auth/users` – список сотрудников (только `MANAGER`).
- `POST /api/v1/auth/users` – создание сотрудника `{ username, full_name, password, role }` (только `MANAGER`, при повторе логина – `409 USERNAME_EXISTS`).
- `PATCH /api/v1/auth/users/{user_id}` – редактирование имени, роли или активности сотрудника `{ full_name?, role?, is_active? }` (только `MANAGER`).
- `PATCH /api/v1/auth/users/{user_id}/password` – сброс пароля сотрудника `{ new_password }` (только `MANAGER`).
- `DELETE /api/v1/auth/users/{user_id}` – удаление уволенного сотрудника (только `MANAGER`; нельзя удалить свой аккаунт или последнего активного управляющего).

### Матрица доступа по ролям

| Раздел/Эндпоинты | Публично | `CASHIER` (Кассир) | `MANAGER` (Управляющий) |
| :--- | :--- | :--- | :--- |
| `GET /health`, `POST /auth/login` | Да | Да | Да |
| `GET /auth/me` | Нет | Да | Да |
| `GET /products`, `GET /dishes` | Нет | Да | Да |
| `GET /inventory/summary`, `/batches`, `/movements` | Нет | Да | Да |
| `POST /orders`, `GET /orders`, `GET /orders/{id}` | Нет | Да | Да |
| `GET /stoplist`, `GET /hot-offers`, `GET /reorder-suggestions` | Нет | Да | Да |
| `GET /events` (SSE) | Нет | Да | Да |
| `GET /supplies`, `POST /supplies` | Нет | `403` | Да |
| `POST /inventory/write-off` | Нет | `403` | Да |
| `POST`/`PATCH /products`, `POST`/`PATCH /dishes` | Нет | `403` | Да |
| `GET /analytics/write-offs`, `/shortages`, `/forecast` | Нет | `403` | Да |
| `GET`/`POST /simulator/*`, `GET`/`POST /auth/users` | Нет | `403` | Да |

---

## Контракт REST API (`/api/v1`)

* Время передаётся в ISO 8601 UTC (`2026-12-12T10:30:00Z`). Количества – числа JSON.
* Списки с пагинацией возвращают `{ items, total, limit, offset }` (`/supplies`, `/inventory/batches`, `/inventory/movements`, `/orders`); остальные возвращают массивы или объекты.
* Бизнес-ошибки: `{ "detail": "...", "code": "SOME_CODE", ... }`. Валидация тела – стандартный `422` FastAPI.

### Заказ и дефицит
`POST /orders` `{ "items": [{ "dish_id", "quantity" }] }` -> `201` с `consumption` (из каких партий списано по FEFO).
При нехватке возвращается **`409`**, списания не выполняются, заказ сохраняется как `REJECTED`:

```json
{
  "detail": "Недостаточно ингредиентов для выполнения заказа",
  "code": "INSUFFICIENT_STOCK",
  "order_id": "...",
  "order_number": "ORD-261213-A1B2C3",
  "shortages": [
    {
      "product_id": "...",
      "name": "Филе куриное маринованное",
      "unit": "g",
      "required_qty": 300,
      "available_qty": 120,
      "shortage_qty": 180
    }
  ]
}
```

### Склад и поставки
* `GET /inventory/summary` – по продуктам: `available_qty` (`= fresh_qty + expiring_soon_qty + critical_qty`), `expired_pending_qty`, `expired_written_off_qty`, `active_batches`, `nearest_expires_at`, `below_min_threshold`.
* `GET /inventory/batches` – фильтры `product_id`, `supply_id`, `status`, `freshness`, `include_closed`. У партии есть хранимый `status` (`ACTIVE`/`DEPLETED`/`EXPIRED`) и вычисляемая свежесть `freshness` (`FRESH`/`EXPIRING_SOON`/`CRITICAL`/`EXPIRED`/`DEPLETED`), а также `remaining_ttl_seconds`. Пороги: `EXPIRING_SOON` – осталось `<= expiry_warning_hours`; `CRITICAL` – `<= max(2 ч, 25% порога)`.
* `GET /inventory/movements` – журнал (`SUPPLY_IN`, `ORDER_OUT`, `EXPIRY_WRITEOFF`, `MANUAL_WRITEOFF`, `ADJUSTMENT`), `quantity_delta` со знаком, фильтры по дате, продукту, партии, заказу и типу.
* `POST /inventory/write-off` – `{ batch_id, quantity?, reason }` (без `quantity` списывается весь остаток партии) или `{ product_id, quantity, reason }` (по FEFO).
* `POST /supplies` – позиция: `product_id`, `quantity` и `shelf_life_hours` или `expires_at` (иначе берётся `default_shelf_life_hours` продукта). Каждая позиция создаёт отдельную партию. Повтор `supply_number` -> `409 SUPPLY_NUMBER_EXISTS`.

### Стоп-лист и «Горячие предложения»
* `GET /stoplist` – блюда в стоп-листе с `missing[]` (на 1 порцию). `?include_available=true` добавляет доступные блюда с `max_servings`.
* `GET /hot-offers` – доступные блюда с «горящими» партиями (до истечения срока меньше `max(порог, 24 ч)`). `priority` 0–100 рассчитывается из срочности (40%), объёма под риском (25%), расхода на порцию (20%) и ограниченности применения (15%), плюс до 10 бонусных баллов за дополнительные горящие ингредиенты.

### Закупки, аналитика и прогноз
* `GET /reorder-suggestions?window_hours=24`
* `GET /analytics/write-offs?period=hour|shift|day|week` (или `hours=`)
* `GET /analytics/shortages?period=hour|shift|day|week` (или `hours=`)
* `GET /analytics/forecast?window_hours=4` (учитывает неиспользованные остатки, которые истекут до исчерпания по расходу – `limited_by_expiry`)

### Real-time: `GET /events` (SSE)
Поток `EventSource` передаёт события: `stock.updated`, `batch.expiring`, `batch.expired`, `stoplist.updated`, `hot_offers.updated`, `order.created`, `order.rejected`. Формат сообщения: `{ id, type, at, data }`.

```ts
const token = localStorage.getItem('shaurmek_auth_token');
const es = new EventSource(`${import.meta.env.VITE_API_URL}/api/v1/events?token=${encodeURIComponent(token)}`);
es.addEventListener('stoplist.updated', (e) => console.log(JSON.parse(e.data).data.items));
```

### Симулятор
`POST /simulator/start` (`interval_seconds`, `step_minutes`, `orders_min`/`orders_max`, `supplies_enabled`, `seed`), `POST /simulator/stop`, `POST /simulator/step` (один шаг вручную), `GET /simulator/status`. Сдвиг виртуальных часов распространяется на сроки годности, автосписание и аналитику.

---

## Архитектурные детали Backend

* **Ledger-first.** Каждое изменение остатка фиксируется в `inventory_movements`; для любой партии выполняется инвариант `remaining_qty = Σ quantity_delta`.
* **Конкурентность.** FEFO-списание выполняется в одной транзакции, партии блокируются `SELECT ... FOR UPDATE` в фиксированном порядке `(product_id, expires_at, received_at, id)`, что исключает гонки и отрицательные остатки.
* **Просрочка.** Фоновый воркер каждые `TICK_INTERVAL_SECONDS` создаёт `EXPIRY_WRITEOFF`, переводит партию в `EXPIRED`, сохраняет `expired_qty` и формирует `ExpiryAlert`. Просроченные партии не участвуют в заказах и до запуска воркера.
* **События.** Публикуются только после успешного коммита транзакции; шина событий работает в памяти процесса `uvicorn` (запускайте один worker или подключайте внешнюю шину при горизонтальном масштабировании).
