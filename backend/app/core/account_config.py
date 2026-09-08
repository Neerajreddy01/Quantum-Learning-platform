"""Supabase configuration. Keys never appear in settings representations or errors."""

from pathlib import Path
import base64
import json
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class AccountSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SUPABASE_", extra="ignore", hide_input_in_errors=True,
                                      env_file=Path(__file__).resolve().parents[2] / ".env")
    url: str = ""
    publishable_key: SecretStr | None = Field(default=None, repr=False)
    secret_key: SecretStr | None = Field(default=None, repr=False)

    @field_validator("publishable_key", "secret_key")
    @classmethod
    def key_kind(cls, value, info):
        if not value or not value.get_secret_value():
            return value
        raw = value.get_secret_value()
        public = info.field_name == "publishable_key"
        if raw.startswith("sb_publishable_" if public else "sb_secret_"):
            return value
        # Config classification only, NOT JWT authorization. Never expose a
        # mistakenly configured service_role JWT in the public config endpoint.
        try:
            claims = json.loads(base64.urlsafe_b64decode(raw.split(".")[1] + "=="))
            if claims.get("role") == ("anon" if public else "service_role"):
                return value
        except (ValueError, IndexError, TypeError):
            pass
        raise ValueError("Use the correct Supabase publishable/anon or secret/service_role key type.")

    @field_validator("url")
    @classmethod
    def safe_origin(cls, value):
        if not value:
            return value
        parsed = urlsplit(value)
        if (not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment
                or parsed.path not in ("", "/") or (parsed.scheme != "https" and not
                (parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}))):
            raise ValueError("Supabase URL must be an HTTPS origin (HTTP only for loopback development).")
        return value.rstrip("/")

    @property
    def auth_ready(self):
        return bool(self.url and self.publishable_key and self.publishable_key.get_secret_value().strip())

    @property
    def ready(self):
        return bool(self.auth_ready and self.secret_key and self.secret_key.get_secret_value().strip())
