# Backend «Шаурмек»

FastAPI + SQLAlchemy 2 + Alembic. Основная БД — PostgreSQL 16, для быстрого старта поддерживается SQLite.
Реализует `docs/TECH_SPEC.md`: журнал движений (ledger), партии и FEFO, автосписание просрочки,
стоп-лист, «Горячие предложения», закупки, аналитика, прогноз, SSE и эмулятор событий.

## Запуск

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

Swagger UI — `http://localhost:8000/docs`. Всё сразу (PostgreSQL + API): `docker compose up --build`.
При старте пустая БД заполняется демо-данными (`SEED_ON_START=true`, также `python -m app.seed`):
18 ингредиентов, 6 блюд меню и 3 поставки, часть партий которых уже «горит».

| Переменная | По умолчанию | Назначение |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./shaurmek.db` | `postgresql+psycopg://user:pass@host:5432/db` |
| `CORS_ORIGINS` | `http://localhost:5173` | origin'ы через запятую |
| `SEED_ON_START` | `true` | загрузить демо-данные в пустую БД |
| `BACKGROUND_WORKERS` | `true` | автосписание/сигналы + цикл эмулятора |
| `TICK_INTERVAL_SECONDS` | `30` | период воркера просрочки |

## Тесты

```bash
pip install -r requirements-dev.txt
pytest                                                    # SQLite в памяти
DATABASE_URL=postgresql+psycopg://user:pass@localhost/shaurmek_test pytest   # + тест гонок
```

## Контракт API (`/api/v1`)

* Время — ISO 8601 UTC (`2026-12-12T10:30:00Z`). Количества — числа JSON (не строки).
* Списки с пагинацией возвращают `{ items, total, limit, offset }` (`/supplies`, `/inventory/batches`,
  `/inventory/movements`, `/orders`); остальные — обычные массивы.
* Ошибки: `{ "detail": "...", "code": "SOME_CODE", ... }`. Валидация тела — стандартный `422` FastAPI.

### Заказ и дефицит
`POST /orders` `{ "items": [{ "dish_id", "quantity" }] }` → `201` с `consumption` (из каких партий списано по FEFO).
При нехватке — **`409`**, ничего не списывается, заказ сохраняется как `REJECTED`:

```json
{ "detail": "Недостаточно ингредиентов для выполнения заказа", "code": "INSUFFICIENT_STOCK",
  "order_id": "…", "order_number": "ORD-261213-A1B2C3",
  "shortages": [{ "product_id": "…", "name": "Филе куриное маринованное", "unit": "g",
                  "required_qty": 300, "available_qty": 120, "shortage_qty": 180 }] }
```

### Склад
* `GET /inventory/summary` — по продуктам: `available_qty` (= `fresh_qty + expiring_soon_qty + critical_qty`),
  `expired_pending_qty` (просрочено, ещё не списано), `expired_written_off_qty`, `active_batches`,
  `nearest_expires_at`, `below_min_threshold`.
* `GET /inventory/batches` — фильтры `product_id`, `supply_id`, `status`, `freshness`, `include_closed`.
  У партии два поля: `status` (`ACTIVE|DEPLETED|EXPIRED`, хранится) и `freshness`
  (`FRESH|EXPIRING_SOON|CRITICAL|EXPIRED|DEPLETED`, вычисляется), а также `remaining_ttl_seconds`.
  Пороги: `EXPIRING_SOON` — осталось ≤ `expiry_warning_hours`; `CRITICAL` — ≤ max(2 ч, 25 % порога).
* `GET /inventory/movements` — журнал (`SUPPLY_IN`, `ORDER_OUT`, `EXPIRY_WRITEOFF`, `MANUAL_WRITEOFF`, `ADJUSTMENT`),
  `quantity_delta` со знаком, фильтры по дате, продукту, партии, заказу, типу.
* `POST /inventory/write-off` — `{ batch_id, quantity?, reason }` (без `quantity` — весь остаток партии) или
  `{ product_id, quantity, reason }` (по FEFO).
* `POST /supplies` — позиция: `product_id`, `quantity` и `shelf_life_hours` **или** `expires_at`
  (иначе берётся `default_shelf_life_hours` продукта). Каждая позиция = отдельная партия.
  Повтор `supply_number` → `409 SUPPLY_NUMBER_EXISTS`.

### Стоп-лист и горячие предложения
* `GET /stoplist` — блюда в стоп-листе с `missing[]` (на 1 порцию). `?include_available=true` — всё меню с `max_servings`.
* `GET /hot-offers` — только доступные блюда с «горящими» партиями (до конца срока < max(порог, 24 ч)).
  `priority` 0–100 = взвешенно: срочность 40 %, объём под риском 25 %, расход на порцию 20 %,
  ограниченность применения 15 % (плюс 3 балла за каждый дополнительный горящий ингредиент, не более +10). `reasons[]` — текст для кассы.

### Закупки, аналитика, прогноз
`GET /reorder-suggestions`, `GET /analytics/write-offs?period=hour|shift|day|week` (или `hours=`),
`GET /analytics/shortages`, `GET /analytics/forecast?window_hours=4`.
Прогноз учитывает, что неиспользованная часть партии пропадёт по сроку годности (`limited_by_expiry`).

### Real-time: `GET /events` (SSE)
`EventSource` слушает события по имени: `stock.updated`, `batch.expiring`, `batch.expired`, `stoplist.updated`,
`hot_offers.updated`, `order.created`, `order.rejected`. Формат: `{ id, type, at, data }`.
`stoplist.updated` и `hot_offers.updated` приходят только при реальном изменении и содержат актуальный список в `data.items`.

```ts
const es = new EventSource(`${import.meta.env.VITE_API_URL}/api/v1/events`);
es.addEventListener('stoplist.updated', (e) => console.log(JSON.parse(e.data).data.items));
```

### Симулятор
`POST /simulator/start` (`interval_seconds`, `step_minutes` — на сколько минут ускорять время за шаг,
`orders_min/max`, `supplies_enabled`, `seed`), `POST /simulator/stop`, `POST /simulator/step` (один шаг вручную),
`GET /simulator/status`. Сдвиг времени общий для всей системы: сроки годности, воркер и аналитика идут по «виртуальным» часам.

## Устройство

* **Ledger-first.** Каждое изменение остатка — запись в `inventory_movements`; для партии
  `remaining_qty = Σ quantity_delta` (проверяется тестом).
* **Конкурентность.** FEFO-списание — в одной транзакции, партии блокируются `SELECT ... FOR UPDATE` в фиксированном порядке
  `(product_id, expires_at, received_at, id)`; параллельные заказы не уводят остаток в минус (тест на 40 параллельных заказов).
* **Просрочка.** Воркер каждые `TICK_INTERVAL_SECONDS` создаёт `EXPIRY_WRITEOFF`, ставит партию в `EXPIRED`,
  фиксирует `expired_qty` и сигналы `ExpiryAlert`. Просроченные партии не участвуют в заказах и без воркера.
* **События.** Публикуются только после успешного коммита; шина — в памяти процесса, поэтому запускайте один процесс
  uvicorn (для нескольких воркеров нужен Redis/pg `LISTEN/NOTIFY`).

## Что не реализовано
`/metrics` для Prometheus, WebSocket-вариант `/events` (есть SSE), авторизация, `idempotency_key` для заказов
(поставки идемпотентны по `supply_number`).
