from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import clock
from app.db import get_db
from app.errors import AppError
from app.models import User, UserRole
from app.schemas import (AdminResetPasswordIn, ChangePasswordIn, LoginIn, TokenOut,
                         UserAdminPatch, UserCreateIn, UserOut, UserSelfPatch)
from app.security import (create_access_token, get_current_user, hash_password,
                          require_manager, verify_password)
from app.services.uow import commit

router = APIRouter(prefix="/auth", tags=["Авторизация"])


def _active_managers_count(db: Session) -> int:
    return int(db.scalar(
        select(func.count(User.id)).where(User.role == UserRole.MANAGER, User.is_active.is_(True))
    ) or 0)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    username = body.username.strip().lower()
    user = db.scalar(select(User).where(User.username == username))
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        raise AppError(401, "INVALID_CREDENTIALS", "Неверный логин или пароль")
    return TokenOut(access_token=create_access_token(user), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(body: UserSelfPatch, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db_user = db.get(User, user.id)
    if not db_user:
        raise AppError(404, "USER_NOT_FOUND", "Пользователь не найден")
    db_user.full_name = body.full_name.strip()
    commit(db)
    return db_user


@router.get("/users", response_model=list[UserOut])
def list_users(_: User = Depends(require_manager), db: Session = Depends(get_db)):
    return db.scalars(select(User).order_by(User.created_at)).all()


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(body: UserCreateIn, _: User = Depends(require_manager), db: Session = Depends(get_db)):
    username = body.username.strip().lower()
    if db.scalar(select(User.id).where(User.username == username)):
        raise AppError(409, "USERNAME_EXISTS", f"Пользователь {username} уже существует")
    user = User(
        username=username,
        full_name=body.full_name.strip(),
        password_hash=hash_password(body.password),
        role=body.role,
        is_active=True,
        created_at=clock.now(),
    )
    db.add(user)
    commit(db)
    return user


@router.post("/change-password")
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise AppError(400, "INVALID_PASSWORD", "Текущий пароль указан неверно")
    db_user = db.get(User, user.id)
    if not db_user:
        raise AppError(404, "USER_NOT_FOUND", "Пользователь не найден")
    db_user.password_hash = hash_password(body.new_password)
    commit(db, refresh=False)
    return {"status": "ok"}


@router.patch("/users/{user_id}/password")
def reset_user_password(
    user_id: UUID,
    body: AdminResetPasswordIn,
    _: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise AppError(404, "USER_NOT_FOUND", "Пользователь не найден")
    target.password_hash = hash_password(body.new_password)
    commit(db, refresh=False)
    return {"status": "ok"}


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user(
    user_id: UUID,
    body: UserAdminPatch,
    current: User = Depends(require_manager),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise AppError(404, "USER_NOT_FOUND", "Пользователь не найден")
    if body.is_active is False and target.id == current.id:
        raise AppError(400, "CANNOT_DEACTIVATE_SELF", "Нельзя отключить собственный аккаунт")
    demoting_last = (
        target.role == UserRole.MANAGER
        and target.is_active
        and ((body.role == UserRole.CASHIER) or (body.is_active is False))
        and _active_managers_count(db) <= 1
    )
    if demoting_last:
        raise AppError(409, "LAST_MANAGER", "Нельзя понизить или отключить единственного активного управляющего")
    if body.full_name is not None:
        target.full_name = body.full_name.strip()
    if body.role is not None:
        target.role = body.role
    if body.is_active is not None:
        target.is_active = body.is_active
    commit(db)
    return target


@router.delete("/users/{user_id}")
def delete_user(user_id: UUID, current: User = Depends(require_manager), db: Session = Depends(get_db)):
    target = db.get(User, user_id)
    if not target:
        raise AppError(404, "USER_NOT_FOUND", "Пользователь не найден")
    if target.id == current.id:
        raise AppError(400, "CANNOT_DELETE_SELF", "Нельзя удалить собственный аккаунт")
    if target.role == UserRole.MANAGER and target.is_active and _active_managers_count(db) <= 1:
        raise AppError(409, "LAST_MANAGER", "Нельзя удалить единственного активного управляющего")
    db.delete(target)
    commit(db, refresh=False)
    return {"status": "ok"}
