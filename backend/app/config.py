from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "No Embromation API"
    app_version: str = "0.1.0"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    ollama_host: str = ""
    ollama_model: str = "llama3.2"
    max_upload_mb: int = 50
    frontend_port: int = 5173
    upload_dir: Path = Path(__file__).resolve().parent.parent / "uploads"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        scheme = "http"
        return [
            f"{scheme}://localhost:{self.frontend_port}",
            f"{scheme}://127.0.0.1:{self.frontend_port}",
        ]


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
