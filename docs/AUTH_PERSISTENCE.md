# Authentication, persistence and AI Tutor preparation

Latest backend repair: [account progress failure and verification](ACCOUNT_PROGRESS_FIX.md).
The later manual reconciliation omitted both progress tables; focused migration
`202609090003_account_progress.sql` is prepared and tested, with hosted application
and authenticated verification still required. No frontend application patch.

Latest Task 22 checkpoint: [hosted read-only inspection and reconciliation
plan](AUTH_RECONCILIATION.md). Backend configuration is now present on
`feat/auth-persistence`; both existing hosted tables are empty but differ from
the draft schema. **Do not run the original migration yet.** The verification
record below describes the earlier local implementation checkpoint; hosted
authentication, persistence and the reconciliation migration remain unverified.

## Scope and checkpoint

Started from a **clean** `integration/develop` at `0e8c47e` (verified VQE/QAOA).
No branch switch, reset, clean, existing-file deletion, deployment or remote
database migration was performed. All quantum simulators, canonical schemas,
algorithm builders, authoritative grading and lesson completion functions remain
unchanged. Existing guest drafts and learning evidence are preserved.

This milestone adds Supabase email/password authentication, owner-isolated saved
circuits, an explicit persistent learning record and a disabled-by-default Gemini
free-tier adapter. It does not redesign the UI or add algorithms.

## Architecture and trust boundaries

- The official **`@supabase/auth-js@2.116.0`** SDK handles signup, password login,
  PKCE confirmation callbacks, refresh/session restoration, auth notifications
  and this-browser logout. `/login`, `/signup` and `/account` reuse the shell.
- `AuthProvider` requests `/api/account/config` for the project's URL and
  publishable key only. Guest pages do not wait for account setup to render.
  The backend is the single configuration source for the implemented integration.
- All account data requests go to **FastAPI**, with a bearer access token and no
  cookies. The backend calls the configured project's `/auth/v1/user` to establish
  identity; it never trusts frontend owner IDs or an unverified decoded JWT.
- Reads forward the user's token to PostgREST and explicitly filter the owner,
  with database **RLS** as an additional boundary. Every write uses the private
  server key and explicitly binds/filters the verified owner. Only server writes
  are granted, preventing direct PostgREST bypass of canonical validation or
  challenge grading. The service key is privileged: protect and rotate it.
- `saved_circuits.circuit_data` uses the existing `SimulationRequest`, including
  backend, seed, shots and every canonical gate. Existing 1–3-qubit/256-gate/
  8192-shot limits, radian angles and q[n−1]…q0 convention apply unchanged.
- Saved Lab workspaces are keyed by **user + record + version**, separate from
  free/guided/challenge/algorithm drafts. Opening a saved record never replaces
  the free draft. Undo/Redo and Code Mode retain the editor's existing semantics.
  Account data is cleared from visible components on logout/account change;
  cancelled/late requests cannot repopulate a newer workspace.
- Create IDs support idempotent retries. Circuit updates/deletes require the
  last loaded version and use atomic conditional writes; conflicts are explicit
  and never overwrite the draft. Database triggers own timestamps/version bumps.
  Delete requires confirmation and is permanent in the account.

## Database migration

`supabase/migrations/202609090001_account_workspaces.sql` creates:

| Table | Important columns / ownership |
| --- | --- |
| `profiles` | `id` → `auth.users`, `display_name`, `created_at`, `updated_at` |
| `saved_circuits` | `id`, `user_id`, `title`, `description`, `circuit_data jsonb`, `version`, timestamps |
| `lesson_progress` | `(user_id, lesson_id)` primary key, `completed_at`, explicit self-reported `source` |
| `challenge_progress` | `(user_id, submission_id)` primary key, challenge ID, server score/completion, canonical circuit/digest, timestamp |

RLS is enabled on every table. Anonymous users have no table privileges.
Authenticated users can SELECT only their own records and cannot directly write
any table. The server role can mutate profiles/circuits and only read/append
progress. User foreign keys cascade on administrative Auth-user deletion.
No delete-account UI is implemented.

Storage is bounded to **100 saved circuits and 100 immutable challenge attempts
per user**, plus four lesson completions. Limit triggers lock the owning Auth
row to serialize concurrent inserts. Existing-ID retries remain valid at capacity.
Circuit JSON objects are limited to 64 KiB at the database boundary as well.

## Persistent progress: explicit and non-destructive

The original session progress stores remain unchanged. Account and Progress
pages display a separate **Account learning record**. The user explicitly chooses
**Add this tab’s progress to account**, with the destination email and candidate
counts visible. Login does not silently import any guest activity.

- Only lessons complete under the existing frontend completion rules are offered.
  The backend validates the known lesson ID and stores a **self-reported**
  completion, not a server-certified lesson grade. It does not replace quizzes,
  experiments or completion rules with an account flag.
- Best/latest challenge evidence currently retained in the tab is submitted as
  the existing `GradeRequest`. FastAPI calls the **unchanged authoritative Qiskit
  grader** again and stores its result; client scores/completion flags are rejected.
- Existing completion rows and attempts are immutable. Retries are deduplicated;
  a reused attempt ID with a different challenge/circuit returns 409. Best scores
  are derived from stored attempts and cannot fall when another attempt is added.
- Partial imports report acknowledged records. Safe retries keep earlier records.
  There is no hidden autosync, automatic conflict overwrite, or wholesale restore
  of account data over session evidence.

This is persistent **summary/attempt storage**, not complete cross-device lesson
resume. Intermediate quiz answers, predictions, hint counters, unsubmitted
attempts and local simulation evidence still live in the tab. An attempt that is
neither best nor latest must be saved before newer attempts replace it locally.

## Environment and setup

Use the existing Python 3.13 environment (verified **3.13.7**) and Node ≥22.12
(verified **25.9.0**). No Python package version changed. Supabase HTTP and Gemini
HTTP use existing **`httpx2==2.12.0`**. The official Auth client requires Node ≥22,
compatible with the existing project.

Set only in ignored `backend/.env` or a deployment secret manager:

| Variable | Meaning / default |
| --- | --- |
| `SUPABASE_URL` | Project HTTPS origin; HTTP allowed only for loopback development |
| `SUPABASE_PUBLISHABLE_KEY` | Project publishable key (legacy anon JWT also accepted) |
| `SUPABASE_SECRET_KEY` | Server-only secret key (legacy service_role JWT also accepted) |
| `QLP_CORS_ORIGINS` | Exact frontend origins if cross-origin access is needed; `[]` with the existing same-origin proxy |
| `AI_PROVIDER` | `gemini`; `disabled`/legacy `openai` cannot enable a paid fallback |
| `AI_MODEL` | `gemini-2.5-flash-lite`, the sole reviewed live model |
| `AI_API_KEY` | Server-only Google API key, no default |
| `AI_FREE_TIER_CONFIRMED` | `false`; operator confirmation that project billing is disabled |
| `QLP_AI_ENABLED` | `false`; explicit opt-in still required |

No Supabase secret/service key or AI key belongs in `VITE_*`, browser source,
chat, logs or Git. Misconfigured public/secret key types are rejected before
public configuration can expose them. The frontend receives no private key.

Hosted setup, **not executed in this milestone**:

1. Select the intended Supabase project and review its current free-plan quotas.
   Review and apply the migration via its SQL editor or the project's existing
   migration workflow. Do not run a database reset. Configure all three backend
   variables from this same project; no project is created automatically.
2. Enable email/password Auth, **email confirmation**, minimum password length
   12, appropriate signup/login rate limits and CAPTCHA where public signup is
   enabled. Configure Site URL and exact redirect allowlist for `/account`.
   The signup UI requires 12–128 characters, but Supabase must enforce the policy.
3. Configure email delivery/SMTP. Test confirmation delivery and PKCE return in
   the same browser, then signup/login/refresh/logout with two disposable accounts.
   No real email delivery was tested here. Password reset/MFA/social login are
   outside this milestone.
4. Verify Alice cannot read/update/delete Bob's record via FastAPI or direct
   PostgREST. Repeat the Bell acceptance flow against this actual project.
5. Keep Gemini disabled unless a dedicated project is confirmed Free Tier with
   **billing disabled**. The key cannot reveal billing status; the confirmation
   variable is an operator guard, not a billing API. Configure only the reviewed
   free-tier model. Do not attach billing or enable a paid fallback.

The public SDK stores its session in browser local storage and refreshes it.
Logout uses `scope: local` (this browser). Supabase access tokens can remain valid
until expiry after logout; configure short JWT lifetimes appropriate to the app.
SessionStorage drafts, including namespaced saved-workspace copies, are local to
the browser, not encrypted. On shared machines, sign out and close the tab; account
authorization does not protect against someone controlling that browser profile.

## API and execution bounds

See the full [account endpoint table](API_CONTRACT.md#authentication-and-personal-data-additions).
This is additive: no simulation, trace, algorithm, grading or Tutor endpoint was
replaced. All personal responses are `no-store`, errors are sanitized, and APIs
accept no frontend `userId` or score fields.

Account routes admit at most **8 active requests per process**, with no wait queue;
5 seconds to read a body, 64 KiB per body, 25-second operation deadline,
8-second HTTP timeout/10-second upstream wall deadline, and 2 MiB upstream response
cap. Circuit lists are paged in 20s; progress returns bounded summaries (not all
stored circuit JSON). There are no automatic write retries.

Gemini reuses the existing Tutor protocol, grounding and proposal validation.
`generateContent` uses a fixed Google URL, key header, JSON response schema,
one candidate, no tools/search and no retries. Full STOP output is required;
malformed, unsafe, truncated, refused or >128 KiB output is rejected. Existing
question/history limits, 30-second default deadline, 2 concurrent requests and
20 requests/minute per-process limit remain. Tutor explains Qiskit-derived facts;
it cannot write saved data, grade a challenge or replace simulation mathematics.

Free-tier content may be used by Google to improve products. The Tutor UI states
this. No account profile, email, saved-record IDs or progress tables are sent to
the model. The selected circuit and bounded recent chat are sent only when the
learner asks a question. Live Gemini answer quality is **not verified**.

## Official references reviewed

- [Supabase signup](https://supabase.com/docs/reference/javascript/auth-signup)
  and [verified user retrieval](https://supabase.com/docs/reference/javascript/auth-getuser)
  informed the SDK flow and server identity boundary.
- [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)
  and [API key types](https://supabase.com/docs/guides/getting-started/api-keys)
  distinguish table grants, owner policies and privileged server credentials.
- [Gemini generateContent](https://ai.google.dev/api/generate-content),
  [pricing](https://ai.google.dev/gemini-api/docs/pricing) and
  [billing](https://ai.google.dev/gemini-api/docs/billing) support the bounded JSON
  adapter and reviewed free-tier model. Recheck availability before enabling it;
  a configuration flag cannot independently verify billing status.
- [PGlite documentation](https://pglite.dev/docs/) describes the embedded
  PostgreSQL engine used only for isolated migration tests.

## Verification record

Baseline before implementation: **2,032 backend tests**, **200 browser tests**,
TypeScript and production build all passed.

Current completed checks:

- **2,134 backend tests passed** (54.74 s): all 2,032 original tests plus 85 account
  tests and 17 Gemini tests. Authentication rejection, ownership, private-key
  handling, canonical circuit validation, idempotency/conflicts, real Bell runs,
  authoritative regrading, limits, upstream failures and Tutor safeguards covered.
- `pip check`: **No broken requirements found**. No Python version/pin upgrades.
- TypeScript and production build passed.
- **8 database tests passed** using **`@electric-sql/pglite@0.5.8`**, development
  only: actual PostgreSQL migration execution, four-table RLS, anonymous denial,
  direct-write denial, JSON round-trip, versioning, append-only progress, limits
  and FK cascade. Supabase's auth schema/roles are explicit fixtures here.
- **215 browser tests passed** (7.5 min): all 200 original regressions and 15 new
  account tests, with no retries. Includes signup/PKCE confirmation, login,
  refresh/session restoration, logout, ownership isolation, save/open/update/delete,
  conflicts, stale responses, explicit progress import/regrading and guest recovery.
  Both simulators were exercised at desktop 1440px and mobile 390px.
- `git diff --check` passed. Existing frontend dependency versions are unchanged;
  no Python dependency versions changed. No real `.env` file is tracked.

The sandboxed backend rerun reproduced the checkpoint's documented macOS Aer
subprocess restriction (three native worker exits, code -6). The full suite then
passed with approved normal macOS permissions, without changing quantum code.
Earlier browser runs exposed test-only button/timing mistakes, which were fixed;
an in-progress frontend edit also caused a Vite hot-reload detachment in an
existing visual smoke test. Final verification uses unchanged frontend files.

Browser authentication uses the **real Supabase SDK against an explicit local
Auth/PostgREST HTTP double**, through real FastAPI. It is not hosted Supabase
verification. The simulator and challenge grader are real, not doubles. The
test-only entrypoints are never imported or enabled by production code.

Observed Bell save → logout → login → open → simulate, 1,024 shots, seed 42:

| Actual simulator | Ideal probabilities | Sampled counts |
| --- | --- | --- |
| Qiskit Aer | P(00)=0.5000000000000001; P(11)=0.4999999999999999; other states 0 | 00: 526, 11: 498 |
| PennyLane | P(00)=P(11)=0.4999999999999999; other states 0 | 00: 515, 11: 509 |

Both desktop/mobile runs preserved canonical gates/settings and opened actual
State Explorer traces. Different samples at the same seed are the established
framework behavior, not parity failure. Rendered signup, Lab, saved results and
trace screenshots were inspected; artifacts are under ignored `frontend/test-results`.

## Changed files

- Backend additions: `core/account_config.py`, `schemas/account.py`,
  `services/accounts.py`, `api/routes/account.py`, `services/gemini_provider.py`.
  Wiring only in `main.py`, `api/router.py`, `core/cors.py`; provider selection in
  `core/tutor_config.py`/`services/tutor.py`. Runtime pins unchanged; requirements
  comment records direct reuse of the existing HTTP transport.
- Frontend additions: `src/auth/{AuthProvider,AuthPages,AccountPage,SavedLab,
  SaveCircuit,AccountProgressPanel}.tsx`, `auth/api.ts`, `auth/account.css`.
  Additive wiring in `main.tsx`, `App.tsx`, `app/AppShell.tsx`, `app/Pages.tsx`,
  `lab/CircuitLab.tsx`; Tutor privacy text and account-only Vite proxy timeout.
- SQL migration above; backend tests `test_accounts.py`, `test_gemini_provider.py`,
  explicit `account_double.py`/`account_browser_app.py`; two old Tutor test fixtures
  explicitly opt into fake free-tier configuration while retaining their doubles.
- Frontend `e2e/accounts.spec.ts`, `tests/database.test.mjs`, package manifests;
  safe environment examples, both READMEs, API contract, AI Tutor report and this file.

During verification, a concurrent change added `@supabase/supabase-js` (range
`^2.116.0`, resolved 2.116.0), `frontend/src/supabase/client.ts` and a private
frontend environment file. These were **not authored or overwritten here**;
they are preserved pending confirmation. The implemented Auth provider does not
import that separate client. The private environment file must not be committed.
The backend still needs its own configuration; the separate `VITE_SUPABASE_*`
variables do not configure `/api/account/config` or authorize server-side writes.
No commit has been made: inclusion/exclusion of those overlapping concurrent
changes needs confirmation before the requested commit. HEAD remains `0e8c47e`
on `integration/develop`; nothing was pushed or deployed.

## Remaining limitations

Hosted Supabase configuration/migration, real email delivery and hosted ownership
acceptance still need the operator's project. Live Gemini is unconfigured and
untested; no paid request occurred. There is no offline persistent database
fallback pretending to be Supabase, no public deployment and no algorithm changes.
Production exposure additionally requires HTTPS, CSP/XSS protection, secret
management, backup/retention policy, shared abuse controls and operational review.
Current request quotas are per process, not distributed/per-user production quotas.
