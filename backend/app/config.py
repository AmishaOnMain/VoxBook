from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    APP_NAME: str = "VoxBook"
    ENVIRONMENT: str = "development"
    DEBUG: bool = False

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'voxbook.db').as_posix()}"
    STORAGE_DIR: str = str(BASE_DIR / "storage")
    MAX_UPLOAD_SIZE_MB: int = 50

    JWT_SECRET_KEY: str = "voxbook-local-dev-secret-key-please-override-in-env-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    COOKIE_NAME: str = "voxbook_session"
    CSRF_COOKIE_NAME: str = "voxbook_csrf"
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    TTS_PROVIDER: str = "edge"
    DEFAULT_VOICE: str = "en-US-AriaNeural"
    DEFAULT_LANGUAGE: str = "en-US"

    LLM_API_URL: str = ""
    LLM_API_KEY: str = ""
    LLM_MODEL: str = ""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def storage_root(self) -> Path:
        path = Path(self.STORAGE_DIR)
        if not path.is_absolute():
            path = (BASE_DIR / path).resolve()
        return path

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
