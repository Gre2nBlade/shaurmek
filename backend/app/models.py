from __future__ import annotations

import enum
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (JSON, Boolean, DateTime, Enum, ForeignKey, Index, Integer,
                        Numeric, String, Text, UniqueConstraint)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import TypeDecorator, Uuid

from app import clock
from app.db import Base


class UTCDateTime(TypeDecorator):

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)


class Category(str, enum.Enum):
    MEAT = "MEAT"
    VEGETABLES = "VEGETABLES"
    SAUCES = "SAUCES"
    BAKERY = "BAKERY"
    ADDONS = "ADDONS"


class Unit(str, enum.Enum):
    G = "g"
    ML = "ml"
    PCS = "pcs"


class BatchStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    DEPLETED = "DEPLETED"
    EXPIRED = "EXPIRED"


class OrderStatus(str, enum.Enum):
    COMPLETED = "COMPLETED"
    REJECTED = "REJECTED"


class MovementType(str, enum.Enum):
    SUPPLY_IN = "SUPPLY_IN"
    ORDER_OUT = "ORDER_OUT"
    EXPIRY_WRITEOFF = "EXPIRY_WRITEOFF"
    MANUAL_WRITEOFF = "MANUAL_WRITEOFF"
    ADJUSTMENT = "ADJUSTMENT"


class Direction(str, enum.Enum):
    IN = "IN"
    OUT = "OUT"


class AlertLevel(str, enum.Enum):
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"
    EXPIRED = "EXPIRED"


class UserRole(str, enum.Enum):
    MANAGER = "MANAGER"
    CASHIER = "CASHIER"


def _enum(cls):
    return Enum(cls, native_enum=False, length=32, validate_strings=True,
                values_callable=lambda e: [m.value for m in e])


QTY = Numeric(12, 3)
JSON_T = JSON().with_variant(JSONB(), "postgresql")


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def _created() -> Mapped[datetime]:
    return mapped_column(UTCDateTime, default=clock.now, nullable=False)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[uuid.UUID] = _uuid_pk()
    sku: Mapped[str] = mapped_column(String(64), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[Category] = mapped_column(_enum(Category))
    unit: Mapped[Unit] = mapped_column(_enum(Unit))
    default_shelf_life_hours: Mapped[int] = mapped_column(Integer)
    expiry_warning_hours: Mapped[int] = mapped_column(Integer)
    min_stock_threshold: Mapped[Decimal] = mapped_column(QTY, default=Decimal(0))
    created_at: Mapped[datetime] = _created()


class Dish(Base):
    __tablename__ = "dishes"

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _created()

    ingredients: Mapped[list[DishIngredient]] = relationship(
        back_populates="dish", cascade="all, delete-orphan", lazy="selectin")


class DishIngredient(Base):
    __tablename__ = "dish_ingredients"

    dish_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("dishes.id", ondelete="CASCADE"), primary_key=True)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id"), primary_key=True)
    quantity: Mapped[Decimal] = mapped_column(QTY)

    dish: Mapped[Dish] = relationship(back_populates="ingredients")
    product: Mapped[Product] = relationship(lazy="selectin")


class Supply(Base):
    __tablename__ = "supplies"

    id: Mapped[uuid.UUID] = _uuid_pk()
    supply_number: Mapped[str] = mapped_column(String(64), unique=True)
    supplier_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    received_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    created_at: Mapped[datetime] = _created()

    batches: Mapped[list[Batch]] = relationship(back_populates="supply", lazy="selectin",
                                                order_by="Batch.created_at")


class Batch(Base):
    __tablename__ = "batches"
    __table_args__ = (Index("ix_batches_product_status_expires", "product_id", "status", "expires_at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    supply_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("supplies.id"), index=True)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id"))
    initial_qty: Mapped[Decimal] = mapped_column(QTY)
    remaining_qty: Mapped[Decimal] = mapped_column(QTY)
    expired_qty: Mapped[Decimal] = mapped_column(QTY, default=Decimal(0))
    received_at: Mapped[datetime] = mapped_column(UTCDateTime)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    status: Mapped[BatchStatus] = mapped_column(_enum(BatchStatus), default=BatchStatus.ACTIVE)
    created_at: Mapped[datetime] = _created()

    supply: Mapped[Supply] = relationship(back_populates="batches")
    product: Mapped[Product] = relationship(lazy="selectin")

    @property
    def code(self) -> str:
        return "B-" + self.id.hex[:6].upper()


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[uuid.UUID] = _uuid_pk()
    order_number: Mapped[str] = mapped_column(String(64), unique=True)
    status: Mapped[OrderStatus] = mapped_column(_enum(OrderStatus), index=True)
    rejection_reason: Mapped[dict | None] = mapped_column(JSON_T, nullable=True)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal(0))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=clock.now, index=True)

    items: Mapped[list[OrderItem]] = relationship(back_populates="order", cascade="all, delete-orphan",
                                                  lazy="selectin")


class OrderItem(Base):
    __tablename__ = "order_items"

    id: Mapped[uuid.UUID] = _uuid_pk()
    order_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("orders.id", ondelete="CASCADE"), index=True)
    dish_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("dishes.id"))
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[Decimal] = mapped_column(Numeric(10, 2))

    order: Mapped[Order] = relationship(back_populates="items")
    dish: Mapped[Dish] = relationship(lazy="selectin")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    __table_args__ = (Index("ix_movements_product_created", "product_id", "created_at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    movement_type: Mapped[MovementType] = mapped_column(_enum(MovementType), index=True)
    direction: Mapped[Direction] = mapped_column(_enum(Direction))
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id"))
    batch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("batches.id"), index=True)
    supply_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("supplies.id"), nullable=True)
    order_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("orders.id"), nullable=True, index=True)
    quantity_delta: Mapped[Decimal] = mapped_column(QTY)
    balance_after_batch: Mapped[Decimal] = mapped_column(QTY)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=clock.now, index=True)

    product: Mapped[Product] = relationship(lazy="selectin")


class ExpiryAlert(Base):
    __tablename__ = "expiry_alerts"
    __table_args__ = (UniqueConstraint("batch_id", "alert_level", name="uq_alert_batch_level"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    batch_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("batches.id"), index=True)
    alert_level: Mapped[AlertLevel] = mapped_column(_enum(AlertLevel))
    triggered_at: Mapped[datetime] = mapped_column(UTCDateTime, default=clock.now)
    acknowledged_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = _uuid_pk()
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(200))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(_enum(UserRole))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _created()
