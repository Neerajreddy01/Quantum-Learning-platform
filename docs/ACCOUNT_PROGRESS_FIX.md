# Account progress failure: backend repair

## Root causes verified against the hosted project

Project reference: `imckkndyfejmwttfdfxk`; backend and frontend configuration agree.
Only read-only, redacted hosted diagnostics were performed by this agent.

1. `GET /api/account/progress` uses `response_model=AccountProgress`. It reads
   `lesson_progress(lesson_id,completed_at,source)` and
   `challenge_progress(submission_id,challenge_id,score,target_achieved,created_at)`.
   Both queries append **`user_id=eq.<verified UUID>`**, retain the caller's JWT
   and use RLS. Their table names and DTO fields are correct.
2. Both hosted progress queries returned **404 / `PGRST205`**. Neither table was
   exposed in the service-role OpenAPI metadata. The manually added migration
   `202609090002_auth_reconciliation.sql` creates neither progress table. These
   missing-schema failures reached `Accounts.http()` and became generic
   `AccountFailure(503)`, **before response-model validation**. A schema-cache
   refresh alone cannot create tables that the reconciliation script omitted.
   See [PostgREST error definitions](https://docs.postgrest.org/en/stable/references/errors.html).
3. The separate frontend message **“Account response could not be validated”**
   originates in the existing account profile/list consumer, not the progress
   consumer. The single inspected hosted profile had `display_name=NULL`.
   The recently relaxed `Profile` schema allowed this as HTTP 200, while the
   existing API consumer correctly requires a string. Returning HTTP 200 does
   not prove that a response meets the client contract.
4. A recent debug change printed `repr(exception)` and returned `str(exception)`.
   Response-validation exceptions may contain database records; this is unsafe
   and obscured the distinction between schema failures and invalid responses.

## Implemented fixes

- `backend/app/schemas/account.py`: `Profile.display_name` is again a string.
  An unset/missing/legacy NULL name maps to `""` in the response only. No profile
  row is overwritten, no name is invented, and optional legacy fields/timestamps
  are preserved. Other malformed types are not silently coerced into valid data.
- `backend/app/services/accounts.py`: known missing-table/column errors
  `PGRST205`, `PGRST204`, `42P01`, `42703` map to **503
  `account_schema_not_ready`** with an actionable sanitized message. Only
  allowlisted error codes are logged, never SQL messages, rows or credentials.
  No service-role read fallback, guessed owner or fake empty progress is added.
- `backend/app/api/routes/account.py`: distinguish response-validation errors
  (**502 `invalid_account_response`**) from schema failures and unexpected
  service errors. Remove raw exception printing/returning; keep safe errors,
  request bounds and admission cleanup. The progress query/response contract
  and authoritative challenge grading remain unchanged.
- `supabase/migrations/202609090003_account_progress.sql`: focused, atomic
  forward migration for the two missing tables. It preserves `profiles`,
  `saved_circuits`, Auth users and existing records. Required UUID owner FKs,
  composite keys, timestamps, checks, RLS, server-only inserts, read-only user
  grants and the 100-attempt limit are included. Restrictive owner guards also
  constrain pre-existing broad permissive read policies; no policy is dropped.
  Incompatible column/PK/FK schemas fail with a rollback. A notification reloads
  the PostgREST schema cache after commit. Apply this version once.

The earlier migrations and user-authored reconciliation file were preserved.
Do **not** rerun migrations 001/002 to fix progress on the existing hosted project.
No authentication rewrite, frontend application patch or simulator edit was made.

## Verification

- Existing account baseline: **85 passed**.
- Focused backend suite after repair: **99 passed**, including 14 new regression
  cases for legacy NULL names, schema errors, ownership filters, validation
  failures, sanitized exception handling and admission cleanup.
- Full backend suite: **2,148 passed (50.42 s)**; `pip check` passed.
- PostgreSQL: **14 passed** (`node --test tests/database.test.mjs tests/account-progress.test.mjs`),
  including six new focused migration tests: retained existing tables/rows,
  exact progress query shapes, FK/check enforcement, owner isolation, direct
  client-write denial, immutable retries, storage limit, compatibility with the
  original canonical bootstrap, restrictive policies and rollback on schema drift.
- Account browser suite: **15 passed (1.1 min)**. Real Supabase SDK and FastAPI,
  explicit local Auth/PostgREST double, real Bell execution through both quantum
  engines. This is not a claim of hosted authenticated verification.
- TypeScript and production build passed. `git diff --check` passed.
- The existing Uvicorn `--reload` supervisor on port 8000 restarted its worker
  after the backend edits (old worker PID 36470 replaced). Live `/openapi.json`
  now shows `Profile.displayName` as `type: string, default: ""`.
- Live unauthenticated requests: `/api/health` **200**, `/api/account/profile`,
  `/api/account/circuits`, `/api/account/progress` **401**. Authorization remains
  enforced. Authenticated versions of all three endpoints pass local tests.
- The browser skill could not connect to an existing signed-in browser. Project
  Chromium tests were used instead; the rendered guest Lab was inspected and
  unchanged. User browser storage, cookies and credentials were not accessed.

## Hosted completion gate

The configured credentials are Supabase **Data API keys**, not SQL execution
credentials. No connected SQL console, CLI or signed-in browser is available.
Consequently, the agent has **not applied migration 003** and cannot claim that
the hosted progress failure is resolved until that migration is applied.

Run **only** `supabase/migrations/202609090003_account_progress.sql` in the confirmed
project's SQL Editor, then refresh the signed-in account page. Verify HTTP 200
and correctly shaped responses for profile, circuits and progress; an account
with no progress should return `{"lessons":[],"attempts":[]}` from the actual
empty database tables. Do not provide keys, passwords or access tokens in chat.
If SQL reports incompatible schema, stop and share the sanitized error rather
than replacing any table or disabling security.

No commit, push, merge or deployment was performed. Existing frontend/backend
supervisors and unrelated local servers were preserved.
