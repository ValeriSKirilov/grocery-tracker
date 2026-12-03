from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(file).resolve().parent
ROOT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    DATABASE_URL: str
    FRONTEND_URL: str

    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env", ROOT_DIR / ".env"),
        extra="ignore",
    )


settings = Settings()
