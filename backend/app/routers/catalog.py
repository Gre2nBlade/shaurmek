from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.errors import AppError
from app.models import Dish, DishIngredient, Product, User
from app.schemas import DishIn, DishOut, DishPatch, ProductIn, ProductOut, ProductPatch
from app.security import get_current_user, require_manager
from app.services.stoplist import compute_availability
from app.services.uow import commit

products_router = APIRouter(prefix="/products", tags=["Справочники"])
dishes_router = APIRouter(prefix="/dishes", tags=["Справочники"])


@products_router.get("", response_model=list[ProductOut])
def list_products(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(Product).order_by(Product.name)).all()


@products_router.post("", response_model=ProductOut, status_code=201)
def create_product(body: ProductIn, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    if db.scalar(select(Product.id).where(Product.sku == body.sku)):
        raise AppError(409, "SKU_EXISTS", f"Продукт с SKU {body.sku} уже существует")
    p = Product(**body.model_dump(), created_at=clock.now())
    db.add(p)
    commit(db)
    return p


@products_router.patch("/{product_id}", response_model=ProductOut)
def patch_product(product_id: UUID, body: ProductPatch, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise AppError(404, "PRODUCT_NOT_FOUND", "Продукт не найден")
    data = body.model_dump(exclude_unset=True)
    if "sku" in data and data["sku"] != p.sku and db.scalar(select(Product.id).where(Product.sku == data["sku"])):
        raise AppError(409, "SKU_EXISTS", f"Продукт с SKU {data['sku']} уже существует")
    for k, v in data.items():
        setattr(p, k, v)
    commit(db)
    return p


def _dish_out(d: Dish, servings: dict) -> dict:
    ms = servings.get(d.id, 0)
    return {"id": d.id, "name": d.name, "description": d.description, "price": d.price,
            "is_active": d.is_active, "max_servings": ms, "in_stoplist": d.is_active and ms == 0,
            "ingredients": [{"product_id": i.product_id, "product_name": i.product.name,
                             "unit": i.product.unit, "quantity": i.quantity} for i in d.ingredients]}


def _servings(db: Session) -> dict:
    return {a.dish.id: a.max_servings for a in compute_availability(db, clock.now(), only_active=False)}


def _check_ingredients(db: Session, ingredients) -> None:
    ids = [i.product_id for i in ingredients]
    if len(set(ids)) != len(ids):
        raise AppError(422, "DUPLICATE_INGREDIENT", "Ингредиент указан в техкарте несколько раз")
    found = set(db.scalars(select(Product.id).where(Product.id.in_(ids))))
    if found != set(ids):
        raise AppError(404, "PRODUCT_NOT_FOUND", "Продукт из техкарты не найден",
                       {"product_ids": [str(i) for i in set(ids) - found]})


@dishes_router.get("", response_model=list[DishOut])
def list_dishes(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    servings = _servings(db)
    return [_dish_out(d, servings) for d in db.scalars(select(Dish).order_by(Dish.name))]


@dishes_router.post("", response_model=DishOut, status_code=201)
def create_dish(body: DishIn, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    _check_ingredients(db, body.ingredients)
    d = Dish(name=body.name, description=body.description, price=body.price, is_active=body.is_active,
             created_at=clock.now())
    d.ingredients = [DishIngredient(product_id=i.product_id, quantity=i.quantity) for i in body.ingredients]
    db.add(d)
    db.flush()
    commit(db)
    return _dish_out(d, _servings(db))


@dishes_router.patch("/{dish_id}", response_model=DishOut)
def patch_dish(dish_id: UUID, body: DishPatch, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    d = db.get(Dish, dish_id)
    if not d:
        raise AppError(404, "DISH_NOT_FOUND", "Блюдо не найдено")
    data = body.model_dump(exclude_unset=True, exclude={"ingredients"})
    for k, v in data.items():
        setattr(d, k, v)
    if body.ingredients is not None:
        _check_ingredients(db, body.ingredients)
        d.ingredients.clear()
        db.flush()
        d.ingredients.extend(DishIngredient(product_id=i.product_id, quantity=i.quantity)
                             for i in body.ingredients)
    db.flush()
    commit(db)
    db.refresh(d)
    return _dish_out(d, _servings(db))
