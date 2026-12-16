import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Generic, TypeVar

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, model_validator

from app.models import (AlertLevel, BatchStatus, Category, Direction, MovementType,
                        OrderStatus, Unit, UserRole)

_num = PlainSerializer(lambda v: float(v), return_type=float, when_used="json")
Qty = Annotated[Decimal, _num]
PosQty = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=3), _num]
NonNegQty = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=3), _num]
Price = Annotated[Decimal, Field(ge=0, max_digits=10, decimal_places=2), _num]

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class ProductIn(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    category: Category
    unit: Unit
    default_shelf_life_hours: int = Field(gt=0)
    expiry_warning_hours: int = Field(gt=0)
    min_stock_threshold: NonNegQty = Decimal(0)


class ProductPatch(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: Category | None = None
    unit: Unit | None = None
    default_shelf_life_hours: int | None = Field(default=None, gt=0)
    expiry_warning_hours: int | None = Field(default=None, gt=0)
    min_stock_threshold: NonNegQty | None = None


class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    sku: str
    name: str
    category: Category
    unit: Unit
    default_shelf_life_hours: int
    expiry_warning_hours: int
    min_stock_threshold: Qty
    created_at: datetime


class DishIngredientIn(BaseModel):
    product_id: uuid.UUID
    quantity: PosQty


class DishIngredientOut(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit: Unit
    quantity: Qty


class DishIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = None
    price: Price
    is_active: bool = True
    ingredients: list[DishIngredientIn] = Field(min_length=1)


class DishPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    price: Price | None = None
    is_active: bool | None = None
    ingredients: list[DishIngredientIn] | None = Field(default=None, min_length=1)


class DishOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    price: Qty
    is_active: bool
    max_servings: int
    in_stoplist: bool
    ingredients: list[DishIngredientOut]


class SupplyItemIn(BaseModel):
    product_id: uuid.UUID
    quantity: PosQty
    shelf_life_hours: float | None = Field(default=None, gt=0)
    expires_at: datetime | None = None


class SupplyIn(BaseModel):
    supply_number: str | None = Field(default=None, min_length=1, max_length=64)
    supplier_name: str | None = None
    comment: str | None = None
    received_at: datetime | None = None
    items: list[SupplyItemIn] = Field(min_length=1)


class SupplyItemOut(BaseModel):
    batch_id: uuid.UUID
    batch_code: str
    product_id: uuid.UUID
    product_name: str
    unit: Unit
    quantity: Qty
    expires_at: datetime


class SupplyOut(BaseModel):
    id: uuid.UUID
    supply_number: str
    supplier_name: str | None
    comment: str | None
    received_at: datetime
    created_at: datetime
    items: list[SupplyItemOut]


class BatchOut(BaseModel):
    id: uuid.UUID
    code: str
    supply_id: uuid.UUID
    product_id: uuid.UUID
    product_name: str
    unit: Unit
    initial_qty: Qty
    remaining_qty: Qty
    expired_qty: Qty
    received_at: datetime
    expires_at: datetime
    remaining_ttl_seconds: int
    status: BatchStatus
    freshness: str


class InventorySummaryItem(BaseModel):
    product_id: uuid.UUID
    name: str
    category: Category
    unit: Unit
    min_stock_threshold: Qty
    available_qty: Qty
    fresh_qty: Qty
    expiring_soon_qty: Qty
    critical_qty: Qty
    expired_pending_qty: Qty
    expired_written_off_qty: Qty
    active_batches: int
    nearest_expires_at: datetime | None
    below_min_threshold: bool


class MovementOut(BaseModel):
    id: uuid.UUID
    movement_type: MovementType
    direction: Direction
    product_id: uuid.UUID
    product_name: str
    unit: Unit
    batch_id: uuid.UUID
    batch_code: str
    supply_id: uuid.UUID | None
    order_id: uuid.UUID | None
    quantity_delta: Qty
    balance_after_batch: Qty
    reason: str | None
    created_at: datetime


class WriteOffIn(BaseModel):
    batch_id: uuid.UUID | None = None
    product_id: uuid.UUID | None = None
    quantity: PosQty | None = None
    reason: str = Field(min_length=1)

    @model_validator(mode="after")
    def _check(self):
        if (self.batch_id is None) == (self.product_id is None):
            raise ValueError("укажите ровно одно из полей: batch_id или product_id")
        if self.product_id is not None and self.quantity is None:
            raise ValueError("для списания по продукту нужно указать quantity")
        return self


class WriteOffOut(BaseModel):
    movements: list[MovementOut]
    total_written_off: Qty


class OrderItemIn(BaseModel):
    dish_id: uuid.UUID
    quantity: int = Field(ge=1, le=1000)


class OrderIn(BaseModel):
    items: list[OrderItemIn] = Field(min_length=1)


class ShortageOut(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    required_qty: Qty
    available_qty: Qty
    shortage_qty: Qty


class OrderItemOut(BaseModel):
    dish_id: uuid.UUID
    dish_name: str
    quantity: int
    unit_price: Qty


class AllocationOut(BaseModel):
    batch_id: uuid.UUID
    batch_code: str
    quantity: Qty


class ConsumptionOut(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    quantity: Qty
    batches: list[AllocationOut]


class OrderOut(BaseModel):
    id: uuid.UUID
    order_number: str
    status: OrderStatus
    total_amount: Qty
    created_at: datetime
    items: list[OrderItemOut]
    shortages: list[ShortageOut] = []
    consumption: list[ConsumptionOut] = []


class InsufficientStockOut(BaseModel):
    detail: str
    code: str
    order_id: uuid.UUID
    order_number: str
    shortages: list[ShortageOut]


class MissingIngredient(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    required_qty: Qty
    available_qty: Qty
    shortage_qty: Qty


class StoplistItem(BaseModel):
    dish_id: uuid.UUID
    name: str
    price: Qty
    max_servings: int
    in_stoplist: bool
    missing: list[MissingIngredient]


class AtRiskBatch(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit: Unit
    batch_id: uuid.UUID
    batch_code: str
    expires_at: datetime
    remaining_ttl_seconds: int
    remaining_qty: Qty
    recipe_qty: Qty


class HotOfferOut(BaseModel):
    dish_id: uuid.UUID
    name: str
    price: Qty
    priority: float = Field(ge=0, le=100)
    max_servings: int
    reasons: list[str]
    at_risk: list[AtRiskBatch]


class ReorderSuggestion(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    available_qty: Qty
    min_stock_threshold: Qty
    stock_ratio: float | None
    consumption_per_hour: Qty
    hours_until_stockout: float | None
    blocked_dishes: list[str]
    at_risk_dishes: list[str]
    target_stock: Qty
    recommended_qty: Qty


class WriteOffProductStat(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    received_qty: Qty
    expiry_written_off_qty: Qty
    manual_written_off_qty: Qty
    total_written_off_qty: Qty
    written_off_percent: float | None


class WriteOffAnalytics(BaseModel):
    period: str
    window_hours: float
    date_from: datetime
    date_to: datetime
    total_received_qty: Qty
    total_expiry_qty: Qty
    total_manual_qty: Qty
    expiry_percent: float | None
    manual_percent: float | None
    items: list[WriteOffProductStat]
    top_losses: list[WriteOffProductStat]


class ShortageStat(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    rejections: int
    total_shortage_qty: Qty
    last_rejected_at: datetime | None
    available_qty: Qty
    in_deficit_now: bool


class ShortageAnalytics(BaseModel):
    period: str
    window_hours: float
    rejected_orders: int
    total_orders: int
    items: list[ShortageStat]


class IngredientForecast(BaseModel):
    product_id: uuid.UUID
    name: str
    unit: Unit
    available_qty: Qty
    consumption_per_hour: Qty
    hours_until_stockout_by_qty: float | None
    hours_until_stockout: float | None
    stockout_at: datetime | None
    limited_by_expiry: bool


class DishForecast(BaseModel):
    dish_id: uuid.UUID
    name: str
    currently_in_stoplist: bool
    hours_until_stoplist: float | None
    stoplist_at: datetime | None
    limiting_product_id: uuid.UUID | None
    limiting_product_name: str | None


class ForecastOut(BaseModel):
    generated_at: datetime
    window_hours: float
    ingredients: list[IngredientForecast]
    dishes: list[DishForecast]


class SimulatorConfig(BaseModel):
    interval_seconds: float = Field(default=2.0, ge=0.1, le=60)
    step_minutes: float = Field(default=10.0, ge=0, le=720)
    orders_min: int = Field(default=1, ge=0, le=50)
    orders_max: int = Field(default=4, ge=0, le=50)
    supplies_enabled: bool = True
    seed: int | None = None

    @model_validator(mode="after")
    def _check(self):
        if self.orders_max < self.orders_min:
            raise ValueError("orders_max должен быть >= orders_min")
        return self


class SimulatorStepIn(BaseModel):
    step_minutes: float | None = Field(default=None, ge=0, le=720)


class SimulatorStepResult(BaseModel):
    advanced_minutes: float
    orders_created: int
    orders_rejected: int
    supplies_created: int
    batches_expired: int
    virtual_now: datetime


class SimulatorStatus(BaseModel):
    running: bool
    config: SimulatorConfig
    steps_done: int
    orders_created: int
    orders_rejected: int
    supplies_created: int
    virtual_now: datetime
    time_offset_seconds: float
    last_step: SimulatorStepResult | None


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    username: str
    full_name: str
    role: UserRole
    is_active: bool
    created_at: datetime


class UserCreateIn(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    full_name: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=4, max_length=128)
    role: UserRole


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=4, max_length=128)


class AdminResetPasswordIn(BaseModel):
    new_password: str = Field(min_length=4, max_length=128)


class UserSelfPatch(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)


class UserAdminPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    role: UserRole | None = None
    is_active: bool | None = None
