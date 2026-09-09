# AI Tutor v1

Originally implemented on `prebuild/ai-tutor` from curriculum checkpoint `9b12c6c`.
The authentication milestone adds a disabled-by-default **Gemini free-tier**
adapter without changing the existing grounding, proposal or grading boundaries.
See [current setup and verification](AUTH_PERSISTENCE.md). Historical v1 test
counts below describe that earlier checkpoint, not the latest total.

## Final Tutor UX and release checkpoint — 2026-09-09

Branch: `feat/ui-polish-sih-2026`; starting commit: `447951c`.
This checkpoint includes the reviewed, previously uncommitted Gemini response fix
and the focused Tutor release pass. No frontend framework, API schema, quantum
engine, Supabase, account ownership, or authentication changes were made.

### Changes and safety boundaries

- Replaced the hardcoded disabled-provider banner with neutral first-use copy and
  status based on the last actual request. A validated reply says “Live AI reply
  received”; only `tutor_not_configured` produces a configuration warning. This
  does not pretend to probe server configuration, expose credentials, or poll a
  paid provider. Reloading starts with unknown availability, not a false promise.
- Added safe Markdown paragraphs, headings, emphasis, lists, blockquotes, code,
  and KaTeX math. Supported math delimiters are `$…$`, `$$…$$`, `\(…\)`, and
  `\[…\]`. Only delimiters are normalized; model equations and original history
  strings are not rewritten. Unicode states remain unchanged. Headings stay
  within the Tutor's hierarchy. HTML is escaped; links are inert and Markdown
  images display alt text without fetching. TeX uses `trust: false`,
  `maxExpand: 200`, `maxSize: 10`, and no shared macros. Unknown/broken notation
  remains visible rather than crashing the application.
- The renderer is memoized and lazy-loaded only for replies, following the React
  review guidance. Its production chunk is 118.39 kB gzip, plus 7.92 kB gzip CSS
  and locally served math fonts; it is not part of the initial page load. A
  renderer/chunk failure falls back to the original plain answer.
- New replies begin at the answer's start instead of jumping to their end. The
  conversation is keyboard-scrollable; typing does not move the reading position.
  The composer stays separate, with scrollable privacy details and visual-viewport
  sizing for small/keyboard-constrained screens. No new animation loops were added.
- Removed temporary provider-envelope logging, including the redacted debug dump.
  Diagnostics now record only HTTP status, rejection stage and allowlisted
  validation paths/types. No request/answer bodies, arbitrary provider messages,
  credentials or stack traces are forwarded to the user. The client maps known
  error codes to its own safe messages.
- Preserved `gemini-3.5-flash-lite` and the verified `thinkingLevel: minimal` fix.
  The non-secret `.env.example` now matches this model but remains disabled,
  credential-free and unconfirmed by default. The real `.env` was not changed.
- All strict provider/client validation, real Qiskit facts, context isolation,
  cancellation, bounded history, rate limits and explicit preview/confirmation
  before replacing a circuit remain in place.

### Verification performed

- Full backend suite: **2,197 passed**, 49.41 seconds, with normal local subprocess
  permissions (the sandbox previously prevented some Qiskit worker executions).
- Tutor Chromium suite: **23 passed**, 27.9 seconds. Covers four lesson contexts,
  real Qiskit grounding with explicit provider doubles, live/unconfigured/error
  status, cancellation, stale replies/proposals, Preview → Confirm → Undo,
  hostile Markdown/TeX, unchanged history, lazy-renderer failure, and long replies
  at 1440×900, 390×844, 320×568 and 390×360.
- Frontend database regression tests: **8 passed** using local PGlite, not hosted
  Supabase. No database configuration or schema was changed.
- Frontend typecheck and production build passed. Package installation used
  `--ignore-scripts`; npm reported **0 vulnerabilities**. KaTeX is deduplicated at
  0.16.47, matching the renderer's supported version.
- **Real Gemini in rendered UI:** a fresh guest Lab asked a beginner concept
  question, then loaded the Bell template and asked for a mathematical circuit
  explanation with no prior history or lesson excerpts. Both requests returned
  HTTP 200, passed client validation, and rendered. Bell facts independently gave
  00/11 probabilities of approximately 0.5 each, with 01/10 zero. The equation
  rendered as MathML/KaTeX. No automatic circuit suggestion was applied.
- The final live browser run had no page errors or horizontal Tutor overflow at
  390px and 320px. This verifies local UI/backend/provider integration, not a
  hosted deployment or comprehensive educational-model quality.

The Browser connection and agent-browser CLI were unavailable. The installed
Playwright Chromium was used in isolated sessions; existing developer servers
were preserved. Screenshots and synthetic response artifacts are outside the
repository at `/private/tmp/qlp-tutor-release-STzs9e`, not committed:

- `live-concept-desktop.png`, `live-bell-desktop.png` — actual live requests.
- `live-bell-390.png`, `live-bell-320.png`, `live-bell-facts-390.png`,
  `live-bell-facts-320.png` — same live Bell conversation, resized.
- `review-equation-1440x1000.png`, `review-equation-390x844.png`,
  `review-equation-320x568.png`, `review-equation-390x360.png` — closer visual review
  by replaying that exact captured synthetic live reply; no extra provider calls.

Desktop concept/Bell and all four equation views were visually inspected. Physical
mobile keyboards and screen-reader speech were not tested; small visual viewports,
keyboard focus, MathML structure and scroll behavior were tested in Chromium.
The full unrelated frontend browser suite was not rerun for this focused pass.

### Remaining release limitations

AI prose remains fallible. The live reply used a loose spinning-coin analogy and
overly broad explanatory language; its wording was preserved, not silently
“corrected” by the UI. Structured validation and correct displayed Qiskit values
do not certify every sentence. The existing numerical-provenance warnings remain,
and the broader model-quality/public-deployment prerequisites below still apply.

### Intended changed files

- `backend/.env.example`
- `backend/app/services/gemini_provider.py`
- `backend/tests/test_gemini_provider.py`
- `frontend/src/tutor/TutorPanel.tsx`
- `frontend/src/tutor/TutorProse.tsx`
- `frontend/src/tutor/tutor.css`
- `frontend/src/api/tutorClient.ts`
- `frontend/e2e/tutor.spec.ts`
- `frontend/package.json`, `frontend/package-lock.json`
- `docs/AI_TUTOR.md`

Renderer references inspected: [react-markdown security](https://github.com/remarkjs/react-markdown#security),
[remark math](https://github.com/remarkjs/remark-math),
[KaTeX options](https://katex.org/docs/options).

## What is real, and what is not yet verified

- Circuit grounding and proposal previews use **real Qiskit** through the existing `trace_circuit` service. They include ideal statevectors, probabilities and reduced states. No sampled measurement counts are generated or inferred for the tutor.
- The application now selects a **Gemini REST adapter**, constrained to `gemini-3.5-flash-lite` and an operator-confirmed billing-disabled project. The original OpenAI adapter and SDK regression tests remain, but selecting `openai` cannot enable a paid request. There is no model double, offline answer bank or fallback chatbot in application code.
- Automated tests use deterministic provider doubles. One group exercises the actual SDK's HTTP serialization and output parser with a local HTTP transport; browser tests call actual FastAPI and Qiskit through an explicitly separate test-only entrypoint. These tests do **not** establish live model quality or account access.
- **Bounded local live Gemini verification passed** in the release check above. Transport tests alone are not evidence of live explanation quality, and broader educational evaluation is still pending.

## Architecture and source boundaries

`POST /api/ai/tutor` is an application endpoint, not a provider proxy.

1. `api/routes/tutor.py` limits streamed request bodies before JSON parsing, sanitizes validation errors, returns non-cacheable errors/responses, and cancels work on observed client disconnect.
2. `schemas/tutor.py` bounds the question/history, accepts only known lesson IDs and reuses `SimulationRequest` for circuits. Selected steps must belong to that circuit.
3. `services/tutor.py` applies admission limits, owns the end-to-end timeout, calls grounding and the provider, and independently validates and traces any proposed replacement.
4. `services/tutor_context.py` calls the existing Qiskit state-trace service in a worker thread. It never accepts client probabilities, amplitudes, Bloch vectors, snippets, provider names, model names or tools.
5. `services/tutor_lessons.py` contains a deliberately small approved subset of the four lessons. Titles/objectives and explanation excerpts are reviewed against the checkpoint; quiz answer keys, grades and experiment evidence are excluded. Maintain these excerpts alongside curriculum edits.
6. `services/tutor_provider.py` retains the provider protocol and educational instruction. `services/gemini_provider.py` supplies a small factory and one bounded REST request to a fixed Google origin. It uses the existing `TutorAnswer` JSON schema, checks a complete STOP candidate, bounds the response to 128 KiB, and validates output again. It supplies no tools, search or retries. The key is a private header, never a query parameter. Unsupported/paid provider selection stays disabled.
7. The frontend `TutorProvider` connects the shell to the canonical Lab request and selected current trace step. `TutorPanel` owns temporary conversation state, request cancellation and explicit proposal confirmation. `api/tutorClient.ts` validates response shape, request identity, probability/amplitude consistency and proposal constraints before rendering.

Trusted educational rules and server-derived facts occupy separate parts of Gemini's `systemInstruction`. Questions and all claimed conversation roles are encoded as **untrusted data inside one user message**, so a forged assistant-history item cannot become a trusted system instruction. Client gate IDs are omitted from model context. There is no repository retrieval, arbitrary URL fetch, code execution, circuit mutation tool, grading tool or evidence-writing capability.

## Contract

Request example:

```json
{
  "question": "Why does H give 50% and 50%?",
  "mode": "circuit",
  "lessonId": "superposition",
  "circuit": {
    "numQubits": 1,
    "gates": [{"id": "h1", "type": "h", "targets": [0], "controls": []}],
    "shots": 1024,
    "backend": "qiskit",
    "seedSimulator": 42
  },
  "selectedStep": 1,
  "history": []
}
```

`mode` is `learn` (default) or `circuit`; circuit mode requires a circuit. Empty gates are valid. `lessonId`, `circuit` and `selectedStep` are nullable; an omitted step means final state. Step 0 is the initial all-zero state, step k is after the kth gate.

Response fields:

| Field | Origin and meaning |
| --- | --- |
| `answer`, `deeper`, `followUp` | Validated AI explanation; optional extra detail and one follow-up |
| `explanationSource` | Always `ai`; never a simulator authority badge |
| `lessonId` | Validated current lesson identifier |
| `facts` | Nullable backend-computed `CircuitFacts` for the **submitted** circuit |
| `suggestion` | Nullable validated complete replacement: title, rationale, canonical circuit, and its own freshly computed facts |

`CircuitFacts` contains `source: "qiskit-trace"`, `bitOrder: "q[n-1]...q[0]"`, `samplingPerformed: false`, the canonical `circuit`, `selectedStep`, `totalSteps`, and selected `snapshots` with the existing `TraceStep` fields. At most 17 snapshots are included: all steps for circuits of up to 16 gates; otherwise initial, first, preceding selected, selected and final (deduplicated). All ordered gates are included in model context, without IDs. The context explicitly marks whether snapshots are complete. It never claims unprovided intermediate values or sampled counts are verified.

Suggestions use a deliberately simpler provider schema (gate type, target, nullable control); the server assigns IDs, preserves current shots/seed, and converts through the **existing canonical circuit schema**, including distinct control/target, unique IDs and in-range wires. Suggestions are limited to 32 gates. Invalid, unsupported, refused or incomplete provider output returns an error, with **no fabricated replacement answer**.

## Configuration and cost controls

Copy the safe template `backend/.env.example` to an ignored local `backend/.env` if needed. Set credentials only through a secure local mechanism; never paste them into chat or a frontend variable. Neither this work nor the test suite creates or saves a key.

| Setting | Default / bound |
| --- | --- |
| `AI_API_KEY` | Missing; server only, represented with `SecretStr` |
| `QLP_AI_ENABLED` | `false`; explicit operator opt-in required |
| `AI_PROVIDER` | `gemini`; `disabled`/legacy `openai` cannot run paid requests |
| `AI_MODEL` | Empty in settings; safe template and live adapter select only `gemini-3.5-flash-lite` |
| `AI_FREE_TIER_CONFIRMED` | `false`; confirm the Google project has billing disabled before opting in |
| `QLP_AI_MAX_OUTPUT_TOKENS` | 1600; configurable 256–4096 |
| `QLP_AI_TIMEOUT_SECONDS` | 30; configurable 1–45 seconds, including grounding and output validation |
| `QLP_AI_MAX_CONCURRENCY` | 2; configurable 1–8 active requests per process; excess requests are rejected, not queued |
| `QLP_AI_REQUESTS_PER_MINUTE` | 20; configurable 1–120, rolling global per-process limit |

No application model name is inferred from the coding agent. Gemini reuses the already-pinned `httpx2==2.12.0`; no Python dependency changed. The legacy OpenAI SDK remains pinned and offline-tested. `QLP_AI_PROVIDER`/`QLP_AI_MODEL` aliases remain compatible; use the new `AI_*` names for configuration. Do not reuse an OpenAI key as a Gemini key.

The HTTP request is capped at 64 KiB with a 5-second body-read deadline. Questions and individual history items are limited to 2000 characters; history is capped at 8 items / 8000 total characters. The frontend sends at most the last two successful exchanges for the exact current lesson/circuit/step. It displays at most 12 turns. Output strings are bounded independently of token limits.

The Vite proxy gives `/api/ai` a 60-second deadline; existing simulation/trace deadlines remain 15 seconds. The frontend tutor deadline is 55 seconds. No automatic retry occurs anywhere in the tutor path. An explicit Retry consumes another free-tier request. Cancellation stops accepting late answers and attempts to cancel server/provider work, but cannot reclaim consumed quota. Local Qiskit worker computation cannot be forcibly interrupted, and is bounded by the existing 3-qubit / 256-gate contract.

Gemini's free tier may use submitted content to improve Google's products; it is **not** zero-retention private chat. Apply an age-appropriate privacy policy before enabling real learner usage. Account profile, email, saved-record IDs and progress tables are never added to prompts. The selected circuit and recent context are sent only on an explicit Tutor request. The API cannot infer the billing tier from a key: operators must keep billing disabled in Google. No paid fallback is implemented.

## Errors

All tutor errors have `{ "error": { "code": "...", "message": "..." } }` and `Cache-Control: no-store`.

| Status | Examples |
| --- | --- |
| 408 | `request_timeout`: body arrival too slow |
| 413 | `request_too_large` |
| 422 | `invalid_request`: bounds, unknown fields, unknown lesson, invalid step or unsupported circuit |
| 429 | `tutor_busy`, `tutor_rate_limited`; includes conservative `Retry-After: 60` |
| 499 | `request_cancelled`: client disconnect detected |
| 502 | `provider_unavailable`, `invalid_provider_response`, `tutor_failed` |
| 503 | `tutor_not_configured`, `grounding_failed` |
| 504 | `tutor_timeout` |

Raw provider errors, secret values, request bodies and attacker-controlled gate IDs are never reflected in error messages. An invalid circuit is explained deterministically at validation; it is not submitted to the LLM or simulator.

## Student experience and integrity

Open **AI Tutor** from the shell while in any of the four lessons, Circuit Lab or State Explorer. The launcher waits for Lab context to finish loading. The desktop drawer overlays the right edge; mobile uses the visible viewport, preserving the underlying canvas dimensions. A native modal dialog plus explicit Tab wrapping keeps keyboard focus inside; Escape/Close restores the launcher.

The tutor offers contextual starting questions, recent chat, optional deeper explanation, distinct Qiskit facts, loading/cancel/retry/errors and clear. Explanations use the safe Markdown/math renderer described above, with original plain text as a fallback. Raw HTML, active generated links, external images and scripts are not enabled.

Changing the current lesson/circuit/step cancels an in-flight answer. Older messages retain their context label but are excluded from new-context history; old proposals cannot be applied to a different circuit/step. No unrelated tab memory or account history is sent to the provider. Chat is held in memory, is not persisted, and is discarded on reload, clear or leaving learning workspaces.

A proposal first appears with **Preview circuit**. Expanding it shows the complete gate order, qubit count, fresh Qiskit facts and replacement warning. **Confirm replacement** is the only path to `useCircuitEditor`'s canonical `replace` action; it remains undoable. Suggestions in lessons are informational; apply them by requesting a proposal in the relevant Lab workspace. The tutor never calls simulation-run/evidence-collection/grading actions or marks a reading complete. Existing deterministic progress and grading remain authoritative.

AI prose is always labeled as AI and can still contain mistakes. Numerical facts come solely from the independent Qiskit panel; the product never parses AI prose into simulator bars or grading data. There is **no comprehensive semantic contradiction detector** for arbitrary prose. Structured validation and instructions cannot establish that every explanation is correct.

## Verification

The final backend run passed **414 tests** (5.30 seconds). The complete browser
suite passed **99 tests** (3.4 minutes), including all 84 existing tests and 15
tutor tests. TypeScript checks, the production frontend build, `pip check` and
`git diff --check` passed. An initial browser run exposed focus/context-loading
races; the final run verifies their fixes. The disconnect cleanup regression is
also fixed and covered by immediate-configuration-error and disconnect tests.

The isolated review instance uses frontend `http://127.0.0.1:5175` and backend
`http://127.0.0.1:8002`, with AI explicitly disabled. A separate Chromium check
verified a real Bell trace at step 2, the actual HTTP 503 configuration error,
390-pixel mobile layout and no JavaScript errors or Vite error overlay. Existing
developer servers on ports 5173/8000 were left running unchanged.

Commands (Python 3.13, existing project environments):

```sh
cd backend
.venv/bin/python -m pytest -q
.venv/bin/python -m pip check
cd ../frontend
npm run typecheck
npm run build
npm run test:e2e
```

`tests/test_tutor.py` covers limits, configuration, failures/timeouts, admission, disconnects, real circuit/trace grounding, context isolation, proposals, and preservation of simulation/trace behavior. `test_tutor_provider.py` uses the real SDK parser against a local transport double. `e2e/tutor.spec.ts` uses `tests/tutor_browser_app.py`, a **test-only server entrypoint** never imported or enabled by product code, plus a separate actually unconfigured product backend test. Browser tests preserve the original lesson/Lab workflows and cover accessibility, mobile width, injection resistance, stale context, cancellation, preview/confirmation and Undo.

Desktop, proposal and mobile screenshots and real H context JSON are written to ignored Playwright `frontend/test-results/` output. Those screenshots explicitly say “provider test double”; they are not evidence of live AI quality.

### Pending bounded live acceptance check

Only after the operator configures a dedicated billing-disabled Google project, the reviewed free-tier model and an explicitly bounded free-tier check:

1. Enable the documented backend settings; verify the project is on the Free Tier in AI Studio. Do not attach billing.
2. Make one H(q0) request with the exact question **“Why does H give 50% and 50%?”**, selected step 1, no history. Verified state: amplitudes approximately `[0.70710678, 0.70710678]`, probabilities `{0: 0.5, 1: 0.5}`, reduced Bloch `(1, 0, 0)`, no sampled counts.
3. Record the exact model, configured token cap, question, actual backend context, actual response and observed usage. Check that it distinguishes amplitudes from probabilities, explains H's fixed transformation, and does not claim sampled counts.
4. If separately authorized, ask **“Why are the Bell state's Bloch vectors at the center?”** for H(q0) then CX(q0→q1), step 2. Check joint purity versus local maximal mixing and the limitation of correlation alone.
5. Run the remaining requested beginner prompts as a reviewed educational evaluation when a separate usage budget is available. Record failures rather than treating a smoke test as comprehensive quality validation.

The bounded local live response check above is now recorded. The broader prompt
evaluation and agreement assessment in this section remain pending.

Official implementation references: [Gemini generateContent](https://ai.google.dev/api/generate-content),
[pricing](https://ai.google.dev/gemini-api/docs/pricing) and
[billing tiers](https://ai.google.dev/gemini-api/docs/billing).

## Changed-file inventory

New backend application modules:

- `backend/app/api/routes/tutor.py`
- `backend/app/core/tutor_config.py`
- `backend/app/schemas/tutor.py`
- `backend/app/services/tutor.py`
- `backend/app/services/tutor_context.py`
- `backend/app/services/tutor_lessons.py`
- `backend/app/services/tutor_provider.py`

New frontend modules:

- `frontend/src/api/tutorClient.ts`
- `frontend/src/tutor/TutorProvider.tsx`
- `frontend/src/tutor/TutorPanel.tsx`
- `frontend/src/tutor/types.ts`
- `frontend/src/tutor/tutor.css`

New verification files:

- `backend/tests/test_tutor.py`
- `backend/tests/test_tutor_provider.py`
- `backend/tests/tutor_browser_app.py` (test-only provider double)
- `frontend/e2e/tutor.spec.ts`

Existing integration/configuration files updated:

- `backend/app/api/router.py`, `backend/app/main.py`
- `backend/.env.example`, `backend/requirements.txt`, `backend/requirements-dev.txt`
- `backend/tests/conftest.py` (isolate AI settings from developer credentials)
- `frontend/src/App.tsx`, `frontend/src/app/AppShell.tsx`, `frontend/src/lab/CircuitLab.tsx`
- `frontend/vite.config.ts` (AI-specific timeout)
- `backend/README.md`, `frontend/README.md`, `docs/API_CONTRACT.md`
- `docs/AI_TUTOR.md` (new implementation/verification report)

Existing Qiskit services, canonical circuit/trace schemas, lesson grading,
curriculum content and editor logic were not changed. No real env file was
created or modified. The React review workflow guided the focus, bounded local
state, cancellation and stable Lab-context integration.

## Before public deployment

This is production-minded preparation, **not a public-security certification**. Supabase now protects personal saved data, but Tutor itself remains public and disabled by default. Shared per-user quotas, distributed admission/rate limits, trusted reverse-proxy configuration, ingress limits, abuse prevention, age-appropriate privacy policy, secret rotation, redacted monitoring, live model-quality evaluations and incident handling remain operational prerequisites. The global process limiter resets on restart, multiplies across workers and can be exhausted by any caller. CORS is not authentication. Do not enable Tutor publicly without these controls and a confirmed billing-disabled project.

This milestone intentionally has no streaming, durable history, account integration, quiz grading by AI, arbitrary code sandbox, general provider proxy or deployment automation.
