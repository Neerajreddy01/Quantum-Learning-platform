"""Gemini REST adapter using the existing TutorProvider contract and grounding.

Only an explicitly confirmed free-tier project and reviewed model may execute.
There are no tools, search, paid fallbacks, retries, or automatic enablement.
"""

import asyncio
import json

import httpx2
from pydantic import ValidationError

from app.core.tutor_config import TutorSettings
from app.schemas.tutor import TutorAnswer, TutorRequest
from app.services.tutor_provider import SYSTEM_INSTRUCTION, TutorFailure


class GeminiProvider:
    def __init__(self, settings: TutorSettings, transport=None):
        self.settings, self.transport = settings, transport

    async def answer(self, request: TutorRequest, context: dict) -> TutorAnswer:
        if not self.settings.ready or self.settings.model != "gemini-2.5-flash-lite":
            raise TutorFailure("tutor_not_configured", "Configure the reviewed Gemini free-tier model and confirm billing is disabled before enabling Tutor.", 503)
        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION},
                {"text": "server_facts=" + json.dumps(context, ensure_ascii=False, separators=(",", ":"))}]},
            "contents": [{"role": "user", "parts": [{"text": json.dumps({
                "question": request.question, "mode": request.mode,
                "untrusted_recent_history": [message.model_dump() for message in request.history],
            }, ensure_ascii=False)}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseJsonSchema": TutorAnswer.model_json_schema(),
                "maxOutputTokens": self.settings.max_output_tokens, "candidateCount": 1,
                "thinkingConfig": {"thinkingBudget": 0}},
        }
        try:
            async with asyncio.timeout(self.settings.timeout_seconds), httpx2.AsyncClient(
                timeout=self.settings.timeout_seconds, trust_env=False, follow_redirects=False, transport=self.transport,
            ) as client:
                # Header credential, not a URL query parameter that access logs expose.
                async with client.stream("POST", "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
                    headers={"x-goog-api-key": self.settings.api_key.get_secret_value()}, json=body) as response:
                    if response.status_code == 429:
                        raise TutorFailure("tutor_rate_limited", "Gemini's free-tier limit was reached. Retry later; no paid fallback is used.", 429)
                    if not response.is_success:
                        raise TutorFailure("provider_unavailable", "Gemini is unavailable. No changes were made. Please retry.")
                    raw = bytearray()
                    async for chunk in response.aiter_bytes():
                        if len(raw) + len(chunk) > 128 * 1024:
                            raise ValueError("Oversized response")
                        raw.extend(chunk)
            data = json.loads(raw)
            candidates = data["candidates"]
            if len(candidates) != 1 or candidates[0].get("finishReason") != "STOP":
                raise ValueError("Incomplete or refused response")
            parts = candidates[0]["content"]["parts"]
            if not parts or any(not isinstance(p.get("text"), str) or p.get("thought") or "functionCall" in p for p in parts):
                raise ValueError("Unexpected response parts")
            return TutorAnswer.model_validate_json("".join(p["text"] for p in parts))
        except (TimeoutError, httpx2.TimeoutException):
            raise TutorFailure("tutor_timeout", "The tutor took too long. Please retry.", 504) from None
        except httpx2.HTTPError:
            raise TutorFailure("provider_unavailable", "Gemini is unavailable. Please retry.") from None
        except (ValidationError, ValueError, KeyError, IndexError, TypeError, AttributeError):
            raise TutorFailure("invalid_provider_response", "The tutor returned an incomplete or invalid answer. No changes were made.") from None


class DisabledProvider:
    async def answer(self, request: TutorRequest, context: dict) -> TutorAnswer:
        raise TutorFailure("tutor_not_configured", "No free AI provider is configured. Simulator and lessons remain available.", 503)


def create_provider(settings: TutorSettings):
    return GeminiProvider(settings) if settings.provider == "gemini" else DisabledProvider()
