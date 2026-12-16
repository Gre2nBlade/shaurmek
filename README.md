<p align="center">
  <img src="logo/b-spiral-lockup.svg" alt="Шаурмек (Shaurmek)" width="420" />
</p>

# Шаурмек (Shaurmek)

Веб-система учёта складских поставок и расходов, контроля сроков годности по партиям (FEFO), автоматического формирования стоп-листа и рекомендаций приоритетных продаж («Горячих предложений») для шаурменной.

---

## Основные возможности

- **Журнал поставок и расходов** – фиксация каждого прихода и расхода по партиям и суммаризация в актуальные складские остатки.
- **Партионный контроль сроков годности** – расчёт оставшегося времени хранения каждой партии, цветовая сигнализация и автоматическое списание просроченной продукции.
- **Заказы и списание по FEFO (First Expired, First Out)** – проверка доступности ингредиентов в реальном времени и списание сначала из партий с самым ранним сроком годности.
- **Автоматический стоп-лист** – мгновенное скрытие недоступных блюд при нехватке или просрочке ингредиентов и возврат в меню после новой поставки.
- **«Горячие предложения»** – ранжированный список доступных блюд с объяснением причины рекомендации для быстрой реализации истекающих ингредиентов.
- **Рекомендации закупок и аналитика** – подсказки по необходимым поставкам, статистика списаний и дефицитных продуктов, прогноз стоп-листа, live-обновления (WebSocket/SSE) и эмулятор событий.

---

## Технологический стек

### Frontend (`frontend/`)
- **Core:** React + TypeScript + Vite
- **Стилизация:** Tailwind CSS
- **Типографика:** Google Sans (интерфейс) + JetBrains Mono (количества, партии и таймеры)
- **Иконки:** [Rune Icons](https://github.com/Runeicons/runeicons) (`runeicons-react`, стиль `Normal`)
- **Тема оформления:** светлая тема (**Clean Light**)

### Backend (`backend/`)
- **Стек:** Python 3.12 + FastAPI + SQLAlchemy 2 (ORM) + Alembic (миграции) + PostgreSQL 16 (psycopg 3). Для быстрого локального запуска без Docker поддерживается SQLite.
- **Ключевое:** JWT-авторизация и разграничение ролей (`MANAGER`/`CASHIER`), неизменяемый журнал движений (ledger), партионный учёт, FEFO-списание в транзакции с `SELECT ... FOR UPDATE`, фоновый воркер автосписания просрочки (`TICK_INTERVAL_SECONDS`), real-time поток событий по SSE (`/api/v1/events`), эмулятор поставок и заказов с ускоренным временем.
- Подробности и контракт API: [docs/API.md](docs/API.md).
- **Как устроена интеграция с Frontend:**
  - слой `frontend/src/api/` по умолчанию работает с живым FastAPI и потоком событий `/api/v1/events` (SSE), передавая JWT-токен в запросах и `?token=` для `EventSource`;
  - при необходимости автономного запуска без сервера поддерживается mock-режим (`VITE_USE_MOCKS=true`), элементы управления симулятором отключаются через `VITE_ENABLE_SIMULATOR=false`, а плашки «Быстрый вход для проверки» с демо-паролями на экране входа – через `VITE_ENABLE_DEMO_LOGIN=false`;
  - загрузка стартовых демо-данных (18 продуктов, 6 блюд, 3 поставки) в пустую БД управляется независимо на бэкенде через `SEED_ON_START=true`/`false` (учётные записи по умолчанию создаются при первом старте автоматически);
  - в dev-режиме запросы `/api/*` проксируются через Vite proxy на `127.0.0.1:8000` (или `VITE_API_URL`), а в Docker-сборке – через Nginx.
- Подробные требования, сущности и список эндпоинтов описаны в [docs/TECH_SPEC.md](docs/TECH_SPEC.md).

---

## Структура репозитория

```text
shaurmek/
├── frontend/          # Клиентское приложение (React + TypeScript + Tailwind CSS)
├── backend/           # Серверная часть (FastAPI + SQLAlchemy + Alembic + PostgreSQL)
├── docs/
│   ├── TECH_SPEC.md   # Техническая спецификация
│   ├── API.md         # Контракт API, роли и переменные окружения
│   └── GIT_RULES.md   # Правила веток и коммитов
├── logo/              # Фирменные логотипы «Шаурмек»
├── .githooks/         # Локальный Git hook для проверки сообщений коммитов
├── docker-compose.yml # Единый запуск PostgreSQL + Backend + Frontend
├── DESIGN.md          # Дизайн-система и токены
└── README.md
```

---

## Быстрый старт

### 1. Клонирование и настройка Git-хуков
```bash
git clone https://github.com/Gre2nBlade/shaurmek.git
cd shaurmek
git config core.hooksPath .githooks
```

### 2. Запуск всего проекта одной командой (Docker Compose)
Из корня репозитория поднимаются PostgreSQL 16, Backend API и Frontend (через Nginx с проксированием `/api` и SSE):
```bash
docker compose up --build
```
После запуска:
- **Веб-интерфейс:** `http://localhost:5173`
- **API и Swagger UI:** `http://localhost:8000/docs`

Чтобы поднять только БД и API без фронтенда:
```bash
docker compose up --build db api
```

### 3. Локальный запуск Backend и Frontend (для разработки)
Сначала запустите Backend (`backend/`):
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # по умолчанию используется SQLite, либо укажите PostgreSQL
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
При первом старте пустая БД автоматически заполняется демо-данными (меню шаурменной и стартовые партии).

Во втором терминале запустите Frontend (`frontend/`):
```bash
cd frontend
npm install
cp .env.example .env          # VITE_USE_MOCKS=false, Vite proxy -> http://127.0.0.1:8000
npm run dev
```

### 4. Вход в систему и роли
При первом запуске в пустой таблице `users` создаются две учётные записи (начальные пароли задаются через `DEFAULT_MANAGER_PASSWORD` и `DEFAULT_CASHIER_PASSWORD` в `backend/.env`, а для продакшена плашки быстрого входа скрываются через `VITE_ENABLE_DEMO_LOGIN=false`; смена имени, пароля и управление сотрудниками доступны прямо в интерфейсе через иконку настроек рядом с кнопкой выхода):
- **Управляющий (`MANAGER`)**: логин `manager`, пароль `manager123` (полный доступ: поставки, списания, меню/техкарты, аналитика, симулятор, пользователи).
- **Кассир (`CASHIER`)**: логин `cashier`, пароль `cashier123` (Дашборд, Касса и заказы, «Горячие предложения» и Стоп-лист, просмотр Склада).

---

## Тестирование

### Backend (`backend/`)
```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest                                                           # тесты на SQLite в памяти
DATABASE_URL=postgresql+psycopg://shaurmek:shaurmek@localhost/shaurmek pytest  # + тест гонок на PostgreSQL
```
Проверяются авторизация и ролевой доступ, инварианты журнала движений (`remaining_qty = Σ quantity_delta`), FEFO-списание, автосписание просрочки, стоп-лист, «Горячие предложения», прогноз и конкурентные заказы.

### Frontend (`frontend/`)
```bash
cd frontend
npm run typecheck
npm run build
```

---

## Документация

- [Техническая спецификация](docs/TECH_SPEC.md)
- [Контракт API и авторизация](docs/API.md)
- [Правила Git и формат коммитов](docs/GIT_RULES.md)
- [Дизайн-система (`DESIGN.md`)](DESIGN.md)
- [Макеты интерфейса в Figma](https://www.figma.com/design/Pt0keQz7qcOpRdqQMOBgt7/%D0%A8%D0%B0%D1%83%D1%80%D0%BC%D0%B5%D0%BA?node-id=0-1&t=H7nVz0sxUJawJW3c-1)

---

## Команда

- **Frontend/UI & UX:** [@Gre2nBlade](https://github.com/Gre2nBlade)
- **Backend:** [@Roman4ik602](https://github.com/Roman4ik602)
