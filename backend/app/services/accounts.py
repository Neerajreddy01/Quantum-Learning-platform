"""Verified Supabase Auth identity; bounded PostgREST access and explicit ownership.

Reads forward the user's JWT (RLS). Writes use a private server key so neither
canonical validation nor authoritative challenge grading can be bypassed by
calling the public PostgREST API. EVERY write includes the verified owner.
"""

import asyncio
import json
import logging
from dataclasses import dataclass, field
from uuid import UUID

import httpx2

from app.core.account_config import AccountSettings

logger = logging.getLogger(__name__)


class AccountFailure(Exception):
    def __init__(self, status: int, code: str, message: str):
        self.status, self.code, self.message = status, code, message


@dataclass(frozen=True)
class Identity:
    id: UUID
    token: str = field(repr=False)


class Accounts:
    def __init__(self, settings: AccountSettings, transport=None):
        self.settings = settings
        self.transport = transport
        self.active = 0

    async def http(self, method, path, *, token=None, admin=False, params=None, body=None, prefer=None):
        settings = self.settings
        if not settings.auth_ready or (admin and not settings.ready):
            raise AccountFailure(503, "account_not_configured", "Account storage is not configured. Guest work is safe.")
        key = settings.secret_key if admin else settings.publishable_key
        headers = {"apikey": key.get_secret_value(), "Accept": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        elif admin and key.get_secret_value().startswith("eyJ"):
            # Legacy service_role JWT; new sb_secret_ keys use the apikey header.
            headers["Authorization"] = f"Bearer {key.get_secret_value()}"
        if prefer:
            headers["Prefer"] = prefer
        try:
            async with asyncio.timeout(10), httpx2.AsyncClient(
                timeout=8, follow_redirects=False, trust_env=False, transport=self.transport,
            ) as client:
                async with client.stream(method, settings.url + path, headers=headers, params=params, json=body) as response:
                    data = bytearray()
                    async for chunk in response.aiter_bytes():
                        if len(data) + len(chunk) > 2 * 1024 * 1024:
                            raise AccountFailure(502, "invalid_account_response", "Account response exceeded the safety limit.")
                        data.extend(chunk)
                    if response.status_code in (401, 403):
                        if admin:
                            raise AccountFailure(503, "account_not_configured", "Account storage is unavailable. Ask the operator to check configuration.")
                        raise AccountFailure(401, "sign_in_required", "Your session could not be verified. Please sign in again.")
                    if response.status_code == 409:
                        raise AccountFailure(409, "save_conflict", "This record changed or already exists. Reload it before saving again.")
                    if not response.is_success:
                        # Do not forward provider bodies, headers, URLs or keys.
                        try:
                            error_body = json.loads(data)
                            error_code = error_body.get("code") if isinstance(error_body, dict) else None
                        except (ValueError, UnicodeDecodeError):
                            error_code = None
                        if path.startswith("/rest/v1/") and isinstance(error_code, str) and error_code in {"PGRST205", "PGRST204", "42P01", "42703"}:
                            # Log only allowlisted codes, never SQL messages/rows.
                            logger.warning("Account database schema unavailable (code=%s)", error_code)
                            raise AccountFailure(503, "account_schema_not_ready",
                                "Account database tables or columns are missing from the API schema. Apply the reviewed account migrations and reload the schema cache.")
                        if response.status_code == 400 and b"QLP_LIMIT" in data:
                            raise AccountFailure(409, "storage_limit", "Your account storage limit was reached.")
                        raise AccountFailure(503, "account_unavailable", "Account service is unavailable. Your local work is safe; retry shortly.")
                    return json.loads(data) if data else None
        except (TimeoutError, httpx2.TimeoutException):
            raise AccountFailure(504, "account_timeout", "Account service timed out. Check saved records before retrying a write.") from None
        except (httpx2.HTTPError, ValueError):
            raise AccountFailure(502, "invalid_account_response", "Account service returned an invalid response. Please retry.") from None

    async def identity(self, authorization: str | None) -> Identity:
        if not authorization or not authorization.startswith("Bearer "):
            raise AccountFailure(401, "sign_in_required", "Sign in to save personal work. Guest exploration remains available.")
        token = authorization[7:]
        if len(token) > 8192 or not token or any(c.isspace() for c in token):
            raise AccountFailure(401, "sign_in_required", "Invalid session. Please sign in again.")
        data = await self.http("GET", "/auth/v1/user", token=token)
        try:
            if data.get("is_anonymous") or data.get("role") != "authenticated":
                raise ValueError()
            return Identity(UUID(data["id"]), token)
        except (KeyError, TypeError, ValueError, AttributeError):
            raise AccountFailure(401, "sign_in_required", "Your session could not be verified. Please sign in again.") from None

    async def read(self, table, user: Identity, *, params=None):
        owner_field = "id" if table == "profiles" else "user_id"
        return await self.http("GET", "/rest/v1/" + table, token=user.token,
                               params={**(params or {}), owner_field: f"eq.{user.id}"})

    async def insert(self, table, user: Identity, body, *, conflict=None):
        owner_field = "id" if table == "profiles" else "user_id"
        return await self.http("POST", "/rest/v1/" + table, admin=True,
                               body={**body, owner_field: str(user.id)},
                               params={"on_conflict": conflict} if conflict else None,
                               prefer="return=representation" + (",resolution=ignore-duplicates" if conflict else ""))

    async def mutate(self, method, table, user: Identity, *, params=None, body=None):
        owner_field = "id" if table == "profiles" else "user_id"
        return await self.http(method, "/rest/v1/" + table, admin=True, body=body,
                               params={**(params or {}), owner_field: f"eq.{user.id}"}, prefer="return=representation")
