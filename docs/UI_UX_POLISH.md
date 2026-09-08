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
- Linear (`https://linear.app/`): public homepage typography, navigation and embedded product composition inspected after loading in `/tmp/qlp-before-linear.png`; restrained hierarchy informed the workspace. No claim about exact fonts or animation behavior.
- IBM Quantum Composer (`https://quantum.cloud.ibm.com/composer`): public editor, operation library, circuit grid, code, probabilities and Q-sphere rendered and inspected in `/tmp/qlp-before-composer.png`. Tool/action hierarchy and region separation informed the Lab. No authenticated workflow inspected.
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
- Targeted rerun: the corrected unconfigured-account guest test passed (1/1). Across the run and correction, all 39 selected scenarios passed.
- Auth browser tests use the existing local Supabase service double with the real SDK. Quantum simulations are real Qiskit/PennyLane. No hosted-account write or paid AI call was performed.
- Local real-API visual review: homepage/login/signup at 1440, 390 and 320px returned no document overflow and no page exceptions. Desktop homepage, full homepage, desktop login, mobile homepage/login/signup screenshots inspected. Refined the 320px hero line breaks after review.
- Homepage trace verified initial `00=100%`, after H `00=01=50%`, and Bell `00=11=50%`; zero elsewhere. Bars follow `basisOrder` explicitly, avoiding JavaScript’s numeric-looking object-key ordering.
- Screenshots: `/tmp/qlp-home-1440.png`, `/tmp/qlp-home-full-1440.png`, `/tmp/qlp-login-1440.png`, `/tmp/qlp-home-390.png`, `/tmp/qlp-login-390.png`, `/tmp/qlp-home-320.png`, `/tmp/qlp-signup-320.png`. Later reviewed corrections supersede initial captures.
- React quality review: independent canvas animation loop with cleanup, passive pointer listeners, no per-frame React state, lazy public route, existing cancellation-safe trace hook, no new packages.

Further screenshot, test, changed-file and limitation records are added as each slice is verified.

### Slice 2: Lab and state exploration

- Search by gate symbol, name or family; result count and clear action; contextual gate description. All 16 operations, parameters and disabled-qubit requirements preserved.
- Compact simulator/save utility row, pill workspace modes, refined grid/gates/connectors, contextual inspector, result tabs, loading/error/stale states, separate lavender exact probabilities and blue-gray sample bars.
- Manual Play/Pause advances actual trace snapshots every 1.1 seconds, stops at the end or on manual scrubbing, and pauses when the document is hidden. No autoplay. Replay starts at the initial state. Existing stale/cancelled/error rules still hide invalid states.
- Direct Bloch camera dragging with pointer capture and cancellation; sliders retained. Camera motion leaves backend vector/purity untouched. Signed component bars derive directly from real and imaginary amplitudes; raw numerical cells retain exact displayed values.
- Mobile default circuit panel uses a horizontally scrollable gate strip, with full searchable groups/settings one tap away. No scroll capture. Code Mode retains a wide two-region layout.
- `npm run build` passed. Browser suites `circuit-lab`, `state-explorer`, `code-mode`, `simulators`: **62 passed**. Includes all gate-code round trips, parameters, multi-qubit operations, keyboard/drag editing, Undo/Redo, preservation, invalidation, backend parity, bit order, outage paths, playback and camera invariance.
- Local Bell UI review at 1440/390/320px: real run + playback reaches step 2, no document overflow, no page exceptions. Inspected `/tmp/qlp-lab-1440.png`, `/tmp/qlp-trace-1440.png`, `/tmp/qlp-code-1440.png`, and mobile strip captures. Mobile compact palette refined twice after rendered inspection.
- Core contrast checks: ink on lavender **5.48:1**; accent text on canvas **6.37:1**; muted text on canvas **5.32:1**, on soft surface **4.94:1**. Focus uses the darker accent; actions use charcoal on lavender.

### Slice 3: algorithm experiment studios

- Four distinct conceptual circuit/graph introductions, a two-column editorial catalog, concise problem briefs and keyboard-accessible theory disclosures. All deeper teaching, mathematics and correctness caveats remain available.
- Clear configure/predict/run/inspect hierarchy, refined oracle queries, marked items, stage groups, target-register results and actual iteration comparisons.
- VQE/QAOA convergence now includes an accessible evaluation scrubber, actual-value readout and chart crosshair. It reads immutable backend evaluation history; no fitted or synthetic curves. Raw evaluation table remains available.
- Build/TypeScript passed. Initial browser run: 40 passed, 3 tests needed the new parent theory disclosure opened before nested math. Updated interaction and added real numeric scrubber assertions. Full rerun: **43/43 passed**, including Qiskit/PennyLane optimization, cancellation, late responses, tiny budgets, invariance, circuit handoff, server outages and expanded mobile details.
- All four module initial views plus catalog captured at 1440/390/320px with no document overflow or page exceptions. All four algorithms also executed through the actual local API for result review.
- Inspected `/tmp/qlp-algorithm-catalog-1440.png`, `/tmp/qlp-algorithm-deutsch-jozsa-1440.png`, `/tmp/qlp-algorithm-vqe-1440.png`, `/tmp/qlp-algorithm-grover-390.png`, `/tmp/qlp-algorithm-qaoa-320.png`, `/tmp/qlp-algorithm-deutsch-jozsa-result-1440.png` and `/tmp/qlp-convergence-1440.png`.
