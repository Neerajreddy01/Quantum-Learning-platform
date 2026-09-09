# Task 22: hosted schema reconciliation — inspection checkpoint

Status: **read-only inspection; no hosted changes approved or applied**.
Branch: `feat/auth-persistence`, HEAD `0e8c47e`. Existing work and servers are
untouched. No commit, restart, signup, row write or migration was performed.

## Confirmed target and credentials

The public project reference is **`imckkndyfejmwttfdfxk`**. The backend URL matches
the existing manually configured frontend URL, and their publishable keys match.
All three required backend settings are nonempty and pass the application's
configuration validation. Effective settings match the ignored backend `.env`;
no environment override redirected the inspection. Keys were neither printed
nor stored in this report. No direct SQL connection or Management API credential
was configured or requested.

## Hosted evidence

Bounded service-role `GET /rest/v1/` returned HTTP 200 with OpenAPI metadata.
`HEAD` requests selecting no records with `Prefer: count=exact` returned
`Content-Range: */0` for both `profiles` and `saved_circuits`: **both are empty**.
No account records or Auth-user data were downloaded.

The following is the **API-exposed schema**, not a complete PostgreSQL catalog
audit. OpenAPI metadata is privilege-dependent and may reflect a schema cache;
absence of an FK annotation does not establish absence of a foreign key,
especially one targeting unexposed `auth.users`.
[PostgREST OpenAPI documentation](https://docs.postgrest.org/en/stable/references/api/openapi.html).

| Object | Hosted API metadata | Versioned migration requires |
| --- | --- | --- |
| `profiles.id` | UUID, required, PK annotation, default `auth.uid()` | UUID NOT NULL PK, FK to `auth.users(id) ON DELETE CASCADE`; no default specified |
| `profiles.username` | Required text, no reported default | Legacy extra column; current API does not supply it |
| `profiles.avatar_url` | Required text, no reported default | Legacy extra column; current API does not supply it |
| `profiles.created_at` | timestamptz, not marked required, no reported default | NOT NULL, default `now()` |
| `profiles.display_name` | Missing | text NOT NULL default `''`, length ≤80 |
| `profiles.updated_at` | Missing | timestamptz NOT NULL default `now()` |
| `saved_circuits.id` | UUID, required, PK annotation, default `gen_random_uuid()` | Same type/PK/default; verify catalog constraints |
| `saved_circuits.user_id` | Required UUID, no FK annotation | FK to `auth.users(id) ON DELETE CASCADE`; actual FK status still unknown |
| `saved_circuits.name` | Text, not marked required | Legacy extra column; canonical API uses `title` |
| `saved_circuits.circuit_data` | jsonb, not marked required | NOT NULL JSON object, serialized JSON ≤64 KiB |
| `saved_circuits.created_at` | timestamptz, default `now()`, not marked required | NOT NULL; retain default |
| `saved_circuits.title` | Missing | text NOT NULL, trimmed length 1–120 |
| `saved_circuits.description` | Missing | text NOT NULL default `''`, length ≤2000 |
| `saved_circuits.version` | Missing | integer NOT NULL default 1, >0 |
| `saved_circuits.updated_at` | Missing | timestamptz NOT NULL default `now()` |
| `lesson_progress`, `challenge_progress` | Not exposed; HEAD returns 404 | Defined tables with owner keys, immutable progress constraints and indexes |

The current API cannot work unchanged against this schema: creating a profile
does not supply the legacy required fields; canonical circuit writes and result
schemas expect absent columns. It is not safe to infer that the progress tables
do not exist merely from a PostgREST 404.

**Still unknown:** true nullability/defaults, FK/check/unique constraints,
incoming dependencies, indexes, table/column grants, RLS enablement and policy
expressions, Auth/profile triggers, QLP function-name collisions and migration
ledger presence. The empty-table count proves neither ownership isolation nor
correct RLS. Supabase API keys are Data API credentials, not a direct SQL login.
[Supabase key roles](https://supabase.com/docs/guides/getting-started/api-keys),
[database connection methods](https://supabase.com/docs/guides/database/connecting-to-postgres).

## Safe reconciliation plan — not executable approval

1. Obtain the catalog snapshot below. If migration history exists, inspect its
   version list before deciding whether an earlier migration may be edited.
2. Retain the existing `profiles` and `saved_circuits` relations, primary keys,
   IDs and all legacy columns (`username`, `avatar_url`, `name`). Do not rename,
   drop, truncate or recreate tables/columns, or overwrite functions/triggers.
3. Use a short transaction with lock/statement deadlines and explicit expected
   schema assertions. Recheck emptiness under a table lock at apply time. Abort
   on new rows or incompatible schema drift; do not invent user IDs, titles,
   circuit JSON or backfill unexpected data automatically.
4. Add absent canonical columns and compatible defaults in place. Strengthen
   canonical NOT NULL/check constraints only after validation. Preserve the
   existing `profiles.id` default if the catalog confirms it is compatible;
   FastAPI continues to provide the verified Auth ID explicitly.
5. Resolve legacy required profile fields before enabling writes. Inspect unique
   constraints and signup-trigger dependencies first. Choose a documented,
   data-preserving compatibility treatment (e.g. make unused legacy fields
   optional if safe), or stop for a decision. Do not blindly default every
   username to an empty string: it could violate a unique constraint.
6. Add missing owner FKs only after checking for equivalent constraints. Validate
   them against `auth.users(id)`; a conflicting delete action or target needs
   explicit review, not silent constraint replacement. Check dependent views,
   incoming FKs and legacy triggers before altering relevant fields.
7. Create progress tables only if the catalog confirms absence; reconcile an
   existing compatible table in place. Add version/timestamp/storage-limit
   triggers and indexes only after checking existing names and definitions.
   Unknown function/trigger collisions cause a safe stop.
8. Keep RLS enabled throughout (enable it if absent). Keep matching owner-read
   policies; explicitly review any conflicting/permissive policy. An additional
   owner policy alone does not neutralize an existing broad permissive policy.
   Revoke only unneeded privileges on these four tables, including any inherited
   PUBLIC/column-level write grants that could bypass server validation. Grant
   authenticated users owner-filtered SELECT only, no anonymous access; server
   writes retain explicit verified ownership and authoritative challenge grading.
   No schema-wide/public grants, RLS disablement, or unreviewed policy deletion.
9. Test fresh installation and adoption of an exact copy of this catalog in
   isolated PostgreSQL, checking relation identity/legacy-column preservation,
   safe rejection of unexpected rows and two-user RLS. Present the final SQL and
   diff for approval **before** any hosted apply.

## Intended migration file

`supabase/migrations/202609090001_account_workspaces.sql` is the current uncommitted
draft. **Do not execute it as written:** its unconditional CREATE TABLE statements
conflict with the existing tables. After the catalog and migration history are
verified, the intended approach is to revise this never-applied draft into one
guarded migration supporting both a fresh database and safe legacy adoption.
It has not been revised or applied during this inspection.

If that version is already recorded remotely, do not edit history or mark it
applied artificially: prepare a new forward-only reconciliation migration instead.
Do not append a second migration behind the currently failing CREATE TABLE draft
and assume a normal full migration run will work.

## Next action: read-only SQL Editor snapshot

In project **`imckkndyfejmwttfdfxk`**, run only:

`supabase/inspection/202609090001_account_schema_readonly.sql`

It uses a repeatable-read, read-only transaction with timeouts and rolls back.
It returns one `account_schema_snapshot` JSON cell covering the four target
relations and relevant trigger metadata. It does not export table rows, Auth
records, function bodies or API credentials. Review the metadata before sharing;
do not include dashboard keys, database passwords or unrelated SQL Editor output.

Send/export that metadata result. This is an inspection request, **not permission
to apply a migration**. No further credential is needed for this SQL Editor step.
Canonical Supabase-client consolidation and hosted signup/cross-device Bell
verification remain pending after schema reconciliation and explicit approval.

## Local verification of this inspection step

The catalog query executed successfully in isolated PGlite PostgreSQL with no
target tables and with legacy-shaped target tables. Assertions covered read-only
mode, FK discovery, RLS flags, owner policies, column-level grants, missing-table
reporting, retained relation OIDs and unchanged row counts. This fixture verifies
the query, **not** the still-unavailable hosted RLS/constraint definitions.
`git diff --check` passed. No application code, migration SQL, running server or
quantum implementation was changed in this inspection step.
