# UI / UX polish — SIH 2026

## Verified safety checkpoint

- Starting branch: `feat/auth-persistence`; clean working tree and empty staging area.
- Preserved checkpoint: `cbb2ee82346b93c24afccd91fbbeff41860d210a` (`stable-auth-progress`). Parent quantum checkpoint: `0e8c47e`.
- UI branch: `feat/ui-polish-sih-2026`, created directly from the verified auth checkpoint. No merge to main, reset, clean, rebase, or push.
- Auth commit includes migration `202609090003_account_progress.sql`. Auth/persistence source, ownership contracts and RLS remain in scope for preservation.
- Ignore checks cover backend/frontend `.env`, `.env.local`, `.venv`, `node_modules`, `dist`, and test results. Tracked-path inspection found only `.env.example` templates. Credential-pattern scan of tracked files found no matching private keys or secret tokens; no values printed.
- Existing local frontend on 5173 and API on 8000 both return HTTP 200. Backend uses `app.main:create_app --factory`; unchanged.

## Audit and implementation sequence

React 19 + TypeScript + Vite; React lazy routes and a custom History API router. Shared `design-system.css` supplies the shell, while feature styles independently cover the Lab, lessons, algorithms, challenges, account and tutor. No animation or component framework dependencies. Existing native SVG Bloch projection, real trace validation, circuit editor history/drafts and isolated Supabase account APIs are retained.

1. Shared tokens and public/workspace route separation.
2. Public homepage, spring membrane, real Bell trace; standalone authentication.
3. Lab hierarchy, palette, inspector/results and meaningful trace motion.
4. Algorithm experiments and result presentation.
5. Dashboard, curriculum, lessons, challenges, progress, account and tutor consistency.
6. Visual review, regression tests, reviewed commits and demo handoff.

## Design direction and references

Cool editorial learning studio: charcoal typography, off-white canvas, pale blue-gray panels, deliberate lavender highlights, rounded surfaces, quiet borders. Original product copy, diagrams and layout; no invented people, statistics, pricing or provider capability.

- QuantumForge Manus (`https://quantumforge-jcwv3y3c.manus.space/`): rendered homepage inspected with installed Playwright Chromium; screenshot `/tmp/qlp-reference.png`. Pill nav, outsized hierarchy, pale experimental panel and airy composition informed the direction. No proprietary assets or text copied. Initial web fetch failed; direct browser rendering succeeded.
- Linear (`https://linear.app/`): public page text and navigation inspected. Initial screenshot captured an incomplete first render; it is not evidence of full motion or page design review.
- IBM Quantum Composer (`https://quantum.cloud.ibm.com/composer`): public toolbars and panel boundaries rendered; initial editor visualization was still loading. No claim of full authenticated workflow inspection.
- Browser plugin discovery returned no connected browsers. Fallback browser CLI was absent. Existing repository Playwright/Chromium used for local and public browser review.

## Tokens

| Role | Value |
| --- | --- |
| Canvas | `#F4F5F7` |
| Ink | `#202833` |
| Muted text | `#5D6674` |
| Primary surface | `#FFFFFF` |
| Soft surface | `#E9EDF3` |
| Pale surface | `#E6EBF3` |
| Borders | `#DCE3EB` |
| Lavender actions | `#A88BFA` with charcoal text |
| Lavender hover | `#9877EF` |
| Accessible accent text/focus | `#6543B5` |
| Lavender wash | `#EEE8FB` |

Typography: local Avenir Next/Avenir with system sans fallback, no external font dependency; monospace for code and basis states. Public hero scales 58–102px; editorial headings 33–68px; body hierarchy 13–16px. Radii 10/20/28px plus pills. Shared spacing uses 4/8/12/16/24/32/48px; public sections use larger responsive rhythm. Mobile form inputs use 16px to avoid iOS zoom.

## Implementation and verification log

- Baseline `npm run build` passed before edits (includes TypeScript).
- Public `/` now has its own composition; workspace dashboard lives at `/dashboard`. Legacy `/?lesson=superposition` stays mapped to the Lab.
- Homepage Bell experiment uses the existing Bell template and validated Qiskit trace client. Results are shown only after a successful real trace. The membrane and algorithm artwork are explicitly conceptual, independent of quantum output.
- Canvas uses a fixed 37×23 spring grid, bounded DPR, no React frame updates, equilibrium sleep, IntersectionObserver, ResizeObserver, hidden-tab suspension and reduced-motion handling. Touch input does not capture or block page scrolling.
- Standalone auth preserves Supabase SDK calls, PKCE, confirmation redirect, session restore and account destination. Adds explicit labels, native validation, visibility toggle, disabled states, safe existing error copy and guest entry.

### Slice 1: public experience and design foundation

- Production build and TypeScript passed after implementation.
- Public/auth/shell browser run: 38 passed, one legacy selector failed because a decorative arrow was removed from the guest link’s accessible name. Selector updated to its semantic label; targeted rerun recorded below.
- Preserved workflows exercised: signup/confirmation, invalid login, PKCE callback, restoration/logout, Bell save/reopen/simulate on both engines at 1440 and 390px, Code Mode, Undo/Redo, deletion confirmation, ownership isolation, late-response cancellation, save conflict, server-regraded progress, guest navigation, curriculum and guided Lab journey.
- Auth browser tests use the existing local Supabase service double with the real SDK. Quantum simulations are real Qiskit/PennyLane. No hosted-account write or paid AI call was performed.
- Local real-API visual review: homepage/login/signup at 1440, 390 and 320px returned no document overflow and no page exceptions. Desktop homepage, full homepage, desktop login, mobile homepage/login/signup screenshots inspected. Refined the 320px hero line breaks after review.
- Homepage trace verified initial `00=100%`, after H `00=01=50%`, and Bell `00=11=50%`; zero elsewhere. Bars follow `basisOrder` explicitly, avoiding JavaScript’s numeric-looking object-key ordering.
- Screenshots: `/tmp/qlp-home-1440.png`, `/tmp/qlp-home-full-1440.png`, `/tmp/qlp-login-1440.png`, `/tmp/qlp-home-390.png`, `/tmp/qlp-login-390.png`, `/tmp/qlp-home-320.png`, `/tmp/qlp-signup-320.png`. Later reviewed corrections supersede initial captures.
- React quality review: independent canvas animation loop with cleanup, passive pointer listeners, no per-frame React state, lazy public route, existing cancellation-safe trace hook, no new packages.

Further screenshot, test, changed-file and limitation records are added as each slice is verified.
