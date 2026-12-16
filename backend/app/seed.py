import logging
from datetime import timedelta
from decimal import Decimal as D

from sqlalchemy import inspect, select
from sqlalchemy.orm import Session

from app import clock
from app.config import settings
from app.db import SessionLocal, engine
from app.models import Category as C, Dish, DishIngredient, Product, Unit as U, User, UserRole
from app.schemas import SupplyIn, SupplyItemIn
from app.security import hash_password
from app.services.inventory import create_supply
from app.services.uow import commit

log = logging.getLogger("seed")

PRODUCTS = {
    "lavash": ("BAKERY-LAVASH", "Лаваш армянский", C.BAKERY, U.PCS, 72, 12, 20),
    "lavash_cheese": ("BAKERY-LAVASH-CHEESE", "Лаваш сырный", C.BAKERY, U.PCS, 72, 12, 15),
    "lavash_mini": ("BAKERY-LAVASH-MINI", "Лаваш мини", C.BAKERY, U.PCS, 72, 12, 15),
    "chicken": ("MEAT-CHICKEN", "Филе куриное маринованное", C.MEAT, U.G, 48, 12, 3000),
    "beef": ("MEAT-BEEF", "Говядина маринованная", C.MEAT, U.G, 48, 12, 2000),
    "falafel": ("MEAT-FALAFEL", "Фалафель", C.MEAT, U.G, 36, 12, 1500),
    "cabbage": ("VEG-CABBAGE", "Капуста пекинская", C.VEGETABLES, U.G, 24, 6, 2000),
    "tomato": ("VEG-TOMATO", "Томаты", C.VEGETABLES, U.G, 24, 6, 1500),
    "cucumber": ("VEG-CUCUMBER", "Огурцы свежие", C.VEGETABLES, U.G, 24, 6, 1200),
    "onion": ("VEG-RED-ONION", "Лук красный", C.VEGETABLES, U.G, 24, 6, 600),
    "mozzarella": ("ADD-MOZZARELLA", "Сыр моцарелла", C.ADDONS, U.G, 72, 12, 800),
    "jalapeno": ("ADD-JALAPENO", "Перец халапеньо", C.ADDONS, U.G, 72, 12, 400),
    "fries": ("ADD-FRIES", "Картофель фри", C.ADDONS, U.G, 48, 12, 3000),
    "garlic_sauce": ("SAUCE-GARLIC", "Соус чесночный", C.SAUCES, U.ML, 72, 12, 1500),
    "tomato_sauce": ("SAUCE-TOMATO", "Соус томатный", C.SAUCES, U.ML, 72, 12, 1000),
    "cheese_sauce": ("SAUCE-CHEESE", "Соус сырный", C.SAUCES, U.ML, 48, 12, 1000),
    "chili_sauce": ("SAUCE-CHILI", "Соус чили", C.SAUCES, U.ML, 72, 12, 800),
    "portion_sauce": ("SAUCE-PORTION", "Соус порционный", C.SAUCES, U.ML, 72, 12, 600),
}

CLASSIC = [("lavash", 1), ("chicken", 150), ("cabbage", 70), ("tomato", 50), ("cucumber", 40),
           ("garlic_sauce", 45), ("tomato_sauce", 25)]
DISHES = [
    ("Шаурма Классическая с курицей", "Курица, овощи, чесночный и томатный соусы", 289, CLASSIC),
    ("Шаурма Сырная", "Сырный лаваш, курица, моцарелла, сырный соус", 329,
     [("lavash_cheese", 1), ("chicken", 140), ("mozzarella", 40), ("cabbage", 50), ("tomato", 40),
      ("cheese_sauce", 50)]),
    ("Шаурма Острая с халапеньо", "Говядина, халапеньо, соус чили", 319,
     [("lavash", 1), ("beef", 150), ("jalapeno", 25), ("onion", 25), ("tomato", 45), ("chili_sauce", 40),
      ("garlic_sauce", 25)]),
    ("Шаурма Мини", "Уменьшенная порция с курицей", 219,
     [("lavash_mini", 1), ("chicken", 100), ("cabbage", 45), ("tomato", 35), ("cucumber", 30),
      ("garlic_sauce", 30)]),
    ("Шаурма Вегетарианская", "Фалафель, овощи, чесночный соус", 269,
     [("lavash", 1), ("falafel", 120), ("cabbage", 80), ("tomato", 60), ("cucumber", 50), ("garlic_sauce", 50)]),
    ("Комбо с картофелем фри", "Классическая шаурма + картофель фри + соус", 399,
     CLASSIC + [("fries", 120), ("portion_sauce", 30)]),
]

SUPPLIES = [
    (40, "Мясной двор", [("chicken", 2500, 48), ("lavash", 40, 72)]),
    (22.5, "Овощная база", [("cabbage", 1500, 24), ("tomato", 1200, 24), ("cucumber", 900, 24)]),
    (2, "Мясной двор", [("chicken", 6000, 48), ("beef", 4000, 48), ("falafel", 2500, 36),
                        ("lavash_cheese", 40, 72), ("lavash_mini", 30, 72), ("mozzarella", 1500, 72),
                        ("jalapeno", 800, 72), ("fries", 5000, 48), ("garlic_sauce", 3000, 72),
                        ("tomato_sauce", 2000, 72), ("cheese_sauce", 2000, 48), ("chili_sauce", 1500, 72),
                        ("portion_sauce", 1500, 72), ("onion", 1000, 24), ("cabbage", 4000, 24),
                        ("tomato", 3000, 24), ("cucumber", 2500, 24)]),
]


def seed_demo(db: Session) -> bool:
    if db.scalar(select(Product.id).limit(1)):
        return False
    now = clock.now()
    ids = {}
    for key, (sku, name, cat, unit, shelf, warn, min_stock) in PRODUCTS.items():
        p = Product(sku=sku, name=name, category=cat, unit=unit, default_shelf_life_hours=shelf,
                    expiry_warning_hours=warn, min_stock_threshold=D(min_stock), created_at=now)
        db.add(p)
        db.flush()
        ids[key] = p.id
    for name, desc, price, recipe in DISHES:
        d = Dish(name=name, description=desc, price=D(price), is_active=True, created_at=now)
        d.ingredients = [DishIngredient(product_id=ids[k], quantity=D(q)) for k, q in recipe]
        db.add(d)
    db.flush()
    for i, (hours_ago, supplier, items) in enumerate(SUPPLIES, 1):
        create_supply(db, SupplyIn(
            supply_number=f"SUP-SEED-{i:04d}", supplier_name=supplier,
            received_at=now - timedelta(hours=hours_ago),
            items=[SupplyItemIn(product_id=ids[k], quantity=D(q), shelf_life_hours=h) for k, q, h in items]), now)
    commit(db, refresh=False)
    return True


def ensure_default_users(db: Session) -> bool:
    if db.scalar(select(User.id).limit(1)):
        return False
    now = clock.now()
    db.add_all([
        User(
            username=settings.default_manager_username.strip().lower(),
            full_name="Анна Соколова",
            password_hash=hash_password(settings.default_manager_password),
            role=UserRole.MANAGER,
            is_active=True,
            created_at=now,
        ),
        User(
            username=settings.default_cashier_username.strip().lower(),
            full_name="Дмитрий Орлов",
            password_hash=hash_password(settings.default_cashier_password),
            role=UserRole.CASHIER,
            is_active=True,
            created_at=now,
        ),
    ])
    commit(db, refresh=False)
    return True


def try_seed_users() -> None:
    if not inspect(engine).has_table("users"):
        return
    with SessionLocal() as db:
        if ensure_default_users(db):
            log.info("Пользователи по умолчанию созданы (manager/cashier)")


def try_seed() -> None:
    insp = inspect(engine)
    if not insp.has_table("products"):
        log.warning("Таблицы не найдены – выполните `alembic upgrade head`; сид пропущен")
        return
    try_seed_users()
    with SessionLocal() as db:
        if seed_demo(db):
            log.info("Демо-данные загружены")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    try_seed()
