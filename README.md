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
- **Ключевое:** неизменяемый журнал движений (ledger), партионный учёт, FEFO-списание в транзакции с `SELECT ... FOR UPDATE`, фоновый воркер автосписания просрочки (`TICK_INTERVAL_SECONDS`), real-time поток событий по SSE (`/api/v1/events`), эмулятор поставок и заказов с ускоренным временем.
- Подробности и контракт API: [backend/README.md](backend/README.md).
- **Как устроена интеграция с Frontend:**
  - все запросы с клиента вынесены в единый слой `frontend/src/api/` со строгими TypeScript-схемами под REST API (`/api/v1/*`) и потоком событий (`/api/v1/events` по SSE или WebSocket);
  - до готовности сервера фронтенд работает в автономном mock-режиме (`VITE_USE_MOCKS=true`) с идентичными структурами данных;
  - для подключения к готовому бэкенду достаточно прописать адрес сервера в `VITE_API_URL` (или в Vite dev-proxy `/api`), включить CORS на стороне FastAPI и переключить `VITE_USE_MOCKS=false`.
- Подробные требования, сущности и список эндпоинтов описаны в [docs/TECH_SPEC.md](docs/TECH_SPEC.md).

---

## Структура репозитория

```text
shaurmek/
├── frontend/          # Клиентское приложение (React + TypeScript + Tailwind CSS)
├── backend/           # Серверная часть (FastAPI + SQLAlchemy + Alembic + PostgreSQL)
├── docs/
│   ├── TECH_SPEC.md   # Техническая спецификация
│   └── GIT_RULES.md   # Правила веток и коммитов
├── logo/              # Фирменные логотипы «Шаурмек»
├── .githooks/         # Локальный Git hook для проверки сообщений коммитов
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

### 2. Запуск Frontend
*(После инициализации приложения в `frontend/`)*:
```bash
cd frontend
npm install
npm run dev
```

### 3. Запуск Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # при необходимости поправьте DATABASE_URL
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```
После запуска Swagger UI доступен по адресу `http://localhost:8000/docs`. При первом старте пустая БД автоматически заполняется демо-данными (меню шаурменной и стартовые партии).

Альтернатива одной командой (PostgreSQL + API в Docker):
```bash
cd backend
docker compose up --build
```

---

## Документация

- [Техническая спецификация](docs/TECH_SPEC.md)
- [Правила Git и формат коммитов](docs/GIT_RULES.md)
- [Дизайн-система (`DESIGN.md`)](DESIGN.md)
- [Макеты интерфейса в Figma](https://www.figma.com/design/Pt0keQz7qcOpRdqQMOBgt7/%D0%A8%D0%B0%D1%83%D1%80%D0%BC%D0%B5%D0%BA?node-id=0-1&t=H7nVz0sxUJawJW3c-1)

---

## Команда

- **Frontend/UI & UX:** [@Gre2nBlade](https://github.com/Gre2nBlade)
- **Backend:** [@Roman4ik602](https://github.com/Roman4ik602)
