from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./shaurmek.db"
    cors_origins: str = "http://localhost:5173"
    api_prefix: str = "/api/v1"
    seed_on_start: bool = True
    background_workers: bool = True
    tick_interval_seconds: float = 30.0
    sse_keepalive_seconds: float = 15.0
    jwt_secret: str = "shaurmek-dev-secret-change-in-prod"
    jwt_expire_minutes: int = 720
    default_manager_username: str = "manager"
    default_manager_password: str = "manager123"
    default_cashier_username: str = "cashier"
    default_cashier_password: str = "cashier123"

    @field_validator("database_url")
    @classmethod
    def _normalize_url(cls, v: str) -> str:
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix):]
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
