"""Gemini REST adapter using the existing TutorProvider contract and grounding.

Only an explicitly confirmed free-tier project and reviewed model may execute.
There are no tools, search, paid fallbacks, retries, or automatic enablement.
"""

import asyncio
import json
import logging
import re

import httpx2
from pydantic import ValidationError

from app.core.tutor_config import TutorSettings
from app.schemas.tutor import TutorAnswer, TutorRequest
from app.services.tutor_provider import SYSTEM_INSTRUCTION, TutorFailure


logger = logging.getLogger(__name__)

JSON_INSTRUCTION = """OUTPUT FORMAT: Return exactly one JSON object matching the
provided TutorAnswer schema, with all four keys: answer, deeper, follow_up, suggestion.
Do not wrap it in markdown fences or add text outside the JSON. The plain-text rule
applies to string values inside this object, not to the JSON envelope.
answer must be a nonblank string (at most 6000 characters). deeper is null or a
nonempty string (at most 4000 characters). follow_up is null or a nonempty string
(at most 300 characters). Always include nullable keys; use JSON null, not an empty
string, the string "null", or an omitted field. Keep optional detail brief so the
entire JSON object fits the output budget; do not leave an unfinished object.
suggestion is null unless the user requests construction or a circuit change.
When present, it has exactly title (1-100 characters), rationale (1-600 characters),
num_qubits (integer 1-3), and gates (at most 32). Each gate has exactly type
(lowercase h/x/z/cx), target (integer in range), and control (null for h/x/z;
a distinct in-range integer for cx). Use snake_case keys, not numQubits or followUp.
Never include facts, probabilities, grades, or other extra fields: the server owns
those results. Escape quotes, backslashes and newlines correctly inside JSON strings.
"""

# Allowlist key names as well as redact values: an unexpected property name can
# itself contain private text. Never log headers, credentials, prompts or prose.
_DIAGNOSTIC_KEYS = frozenset({
    "answer", "deeper", "follow_up", "suggestion",
    "title", "rationale", "num_qubits", "gates", "type", "target", "control",
})


def _normalize_json(text: str) -> str:
    # Only transport/presentation whitespace and a COMPLETE outer fence may be
    # removed. Never repair syntax, extract a substring, coerce or fill fields.
    text = text.strip().removeprefix("\ufeff").strip()
    if text.startswith("```"):
        match = re.fullmatch(r"```(?:json)?[ \t]*\r?\n(.*?)\r?\n```", text, re.DOTALL | re.IGNORECASE)
        if match is None:
            raise ValueError("Invalid JSON fence")
        text = match[1].strip().removeprefix("\ufeff").strip()
    return text


class GeminiProvider:
    def __init__(self, settings: TutorSettings, transport=None):
        self.settings, self.transport = settings, transport

    async def answer(self, request: TutorRequest, context: dict) -> TutorAnswer:
        if not self.settings.ready or self.settings.model != "gemini-3.5-flash-lite":
            raise TutorFailure("tutor_not_configured", "Configure the reviewed Gemini free-tier model and confirm billing is disabled before enabling Tutor.", 503)
        body = {
            "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION + "\n" + JSON_INSTRUCTION},
                {"text": "server_facts=" + json.dumps(context, ensure_ascii=False, separators=(",", ":"))}]},
            "contents": [{"role": "user", "parts": [{"text": json.dumps({
                "question": request.question, "mode": request.mode,
                "untrusted_recent_history": [message.model_dump() for message in request.history],
            }, ensure_ascii=False)}]}],
            "generationConfig": {"responseMimeType": "application/json", "responseJsonSchema": TutorAnswer.model_json_schema(),
                "maxOutputTokens": self.settings.max_output_tokens, "candidateCount": 1,
                "thinkingConfig": {"thinkingLevel": "minimal"}},
        }
        stage = "response_body"
        try:
            async with asyncio.timeout(self.settings.timeout_seconds), httpx2.AsyncClient(
                timeout=self.settings.timeout_seconds, trust_env=False, follow_redirects=False, transport=self.transport,
            ) as client:
                # Header credential, not a URL query parameter that access logs expose.
                async with client.stream("POST", "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
                    headers={"x-goog-api-key": self.settings.api_key.get_secret_value()}, json=body) as response:
                    if response.status_code == 429:
                        raise TutorFailure("tutor_rate_limited", "Gemini's free-tier limit was reached. Retry later; no paid fallback is used.", 429)
                    if not response.is_success:
                        logger.warning("Gemini request rejected: http_status=%s", response.status_code)
                        raise TutorFailure("provider_unavailable", "Gemini is unavailable. No changes were made. Please retry.")
                    raw = bytearray()
                    async for chunk in response.aiter_bytes():
                        if len(raw) + len(chunk) > 128 * 1024:
                            raise ValueError("Oversized response")
                        raw.extend(chunk)
            data = json.loads(raw)
            stage = "candidate_envelope"
            candidates = data["candidates"]
            if len(candidates) != 1 or candidates[0].get("finishReason") != "STOP":
                raise ValueError("Incomplete or refused response")
            stage = "response_parts"
            parts = candidates[0]["content"]["parts"]
            if not parts or any(not isinstance(p.get("text"), str) or p.get("thought") or "functionCall" in p for p in parts):
                raise ValueError("Unexpected response parts")
            stage = "answer_json"
            return TutorAnswer.model_validate_json(_normalize_json("".join(p["text"] for p in parts)))
        except (TimeoutError, httpx2.TimeoutException):
            raise TutorFailure("tutor_timeout", "The tutor took too long. Please retry.", 504) from None
        except httpx2.HTTPError:
            # Exception bodies/URLs can contain credentials or private data.
            logger.warning("Gemini transport failed")
            raise TutorFailure("provider_unavailable", "Gemini is unavailable. Please retry.") from None
        except ValidationError as exc:
            issues = [{"type": error["type"], "loc": [part if isinstance(part, int) or part in _DIAGNOSTIC_KEYS else "<unknown field>" for part in error["loc"]]}
                      for error in exc.errors(include_input=False, include_context=False, include_url=False)[:8]]
            logger.warning("Gemini answer failed strict validation: %s", json.dumps(issues))
            raise TutorFailure("invalid_provider_response", "The tutor returned an incomplete or invalid answer. No changes were made.") from None
        except (ValueError, KeyError, IndexError, TypeError, AttributeError, RecursionError):
            logger.warning("Gemini response rejected: stage=%s", stage)
            raise TutorFailure("invalid_provider_response", "The tutor returned an incomplete or invalid answer. No changes were made.") from None


class DisabledProvider:
    async def answer(self, request: TutorRequest, context: dict) -> TutorAnswer:
        raise TutorFailure("tutor_not_configured", "No free AI provider is configured. Simulator and lessons remain available.", 503)


def create_provider(settings: TutorSettings):
    return GeminiProvider(settings) if settings.provider == "gemini" else DisabledProvider()
