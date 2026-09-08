"""Server-only free-tier preparation. No provider is enabled by default."""

from pathlib import Path
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class TutorSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="QLP_AI_", extra="ignore", env_file_encoding="utf-8", hide_input_in_errors=True, populate_by_name=True,
        env_file=Path(__file__).resolve().parents[2] / ".env",
    )

    enabled: bool = False
    provider: Literal["gemini", "disabled", "openai"] = Field(default="gemini", validation_alias=AliasChoices("AI_PROVIDER", "QLP_AI_PROVIDER"))
    model: str = Field(default="", max_length=120, pattern=r"^[a-zA-Z0-9._:-]*$", validation_alias=AliasChoices("AI_MODEL", "QLP_AI_MODEL"))
    api_key: SecretStr | None = Field(default=None, validation_alias=AliasChoices("AI_API_KEY", "OPENAI_API_KEY"), repr=False)
    # The API cannot determine a key's billing tier. Operators must confirm the
    # Google project has billing disabled; no automatic paid-provider fallback.
    free_tier_confirmed: bool = Field(default=False, validation_alias="AI_FREE_TIER_CONFIRMED")
    max_output_tokens: int = Field(default=1600, ge=256, le=4096)
    timeout_seconds: float = Field(default=30, ge=1, le=45)
    max_concurrency: int = Field(default=2, ge=1, le=8)
    requests_per_minute: int = Field(default=20, ge=1, le=120)

    @property
    def ready(self) -> bool:
        return bool(self.enabled and self.provider == "gemini" and self.free_tier_confirmed
                    and self.model and self.api_key and self.api_key.get_secret_value().strip())
