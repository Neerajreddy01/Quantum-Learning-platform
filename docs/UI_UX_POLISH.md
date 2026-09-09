# UI / UX polish — SIH 2026

## Verified safety checkpoint

- Starting branch: `feat/auth-persistence`; clean working tree and empty staging area.
- Preserved checkpoint: `cbb2ee82346b93c24afccd91fbbeff41860d210a` (`stable-auth-progress`). Parent quantum checkpoint: `0e8c47e`.
- UI branch: `feat/ui-polish-sih-2026`, created directly from the verified auth checkpoint. No merge to main, reset, clean, rebase, or push.
- Reviewed implementation commits: `1f550dc` (public/auth), `916d31d` (Lab/state), `664db59` (algorithms), `6d7970a` (learning workspace/account/motion). Final delivery documentation is committed separately after regression completion.
- Auth commit includes migration `202609090003_account_progress.sql`. Auth/persistence source, ownership contracts and RLS remain in scope for preservation.
- Ignore checks cover backend/frontend `.env`, `.env.local`, `.venv`, `node_modules`, `dist`, and test results. Tracked environment paths contain only `.env.example` templates. Final credential-pattern review identified the pre-existing explicit local test credential marker in `backend/tests/account_double.py`; no private-key headers or newly introduced production credentials were identified. No credential values printed or changed.
- Existing local frontend on 5173 and API on 8000 both return HTTP 200. Backend uses `app.main:create_app --factory`; unchanged.

## Audit and implementation sequence

React 19 + TypeScript + Vite; React lazy routes and a custom History API router. Shared `design-system.css` supplies the shell, while feature styles independently cover the Lab, lessons, algorithms, challenges, account and tutor. The baseline had no animation or component framework dependencies; the final motion slice adds only Framer Motion's compact native-animation entry point. Existing native SVG Bloch projection, real trace validation, circuit editor history/drafts and isolated Supabase account APIs are retained.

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
| Lavender hover | `#9D7DF0` |
| Accessible accent text/focus | `#6543B5` |
| Lavender wash | `#EEE8FB` |

Typography: local Avenir Next/Avenir with system sans fallback, no external font dependency; monospace for code and basis states. Public hero scales 42–82px after the hero-clarity refinement below; editorial headings 33–68px; body hierarchy 13–16px, with smaller supporting metadata. Radii 10/20/28px plus pills. Shared spacing uses 4/8/12/16/24/32/48px; public sections use larger responsive rhythm. Mobile form inputs use 16px to avoid iOS zoom.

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

### Slice 4: the learning workspace

- Dashboard greets signed-in learners with their actual stored profile name. A read-only, abortable summary validates the expected owner and displays the three most recent saved circuits. Guest, empty, loading, error and retry states remain distinct. Account-keyed mounting prevents one user's summary from appearing for another.
- Next lessons and curriculum progress still derive from existing session evidence. New milestone and activity panels derive from actual completed activities, server-graded challenge records, and saved-circuit update timestamps. No new analytics storage, invented dates, streaks, XP or fictional achievements.
- Curriculum roadmap, all four lesson layouts, assessment choices, completion feedback, challenge catalog/workspace and progress records share the studio surface and typography system. Mobile lesson sections form a keyboard-accessible horizontal navigator; the scientific content and completion rules are unchanged.
- Account profile, circuit library, version/date metadata, save/refresh states, pagination and deletion confirmation are fully styled. Existing auth calls, ownership checks, immutable progress import, conflict behavior, draft isolation and RLS are unchanged.
- Tutor drawer has a clearer context summary, suggested questions, message hierarchy, verified-fact/circuit suggestion presentation and mobile composer. Availability copy explicitly identifies the provider requirement. No paid provider, fabricated response or simulated reasoning added.
- Initial workspace browser run: **93 passed / 6 failed**. All six failures exposed one genuine mobile lesson grid-width regression introduced by the horizontal navigator. Added `min-width: 0` and a bounded width; actual 320/390px renders verified. Targeted rerun: **16/16 passed**, including all six affected route/keyboard checks, complete mobile lesson journeys, homepage/trace states and account-library retry.
- Account tests now verify real profile names, actual saved-circuit links, library retry and cross-owner isolation at 1440/390/320px. A milestone test requires an actual server-graded challenge completion before awarding the corresponding milestone.
- Reviewed desktop dashboard, progress and challenges, mobile curriculum/lesson and tutor captures: `/tmp/qlp-workspace-dashboard-1440.png`, `/tmp/qlp-workspace-progress-1440.png`, `/tmp/qlp-workspace-challenges-1440.png`, `/tmp/qlp-final-learn-390.png`, `/tmp/qlp-lesson-mobile-final-320.png`, `/tmp/qlp-tutor-390.png`. Correct Bell challenge: `/tmp/qlp-refined-challenges-bell-390.png`.
- Filled-account captures are generated by the `personal dashboard and account library use owner data` tests under ignored `frontend/test-results/`, including `account-1440.png` and `personal-dashboard-320.png`. These use local service-double accounts, not hosted customer data.

### Slice 5: restrained motion, consistency and visual QA

- Added pinned `framer-motion@13.2.0`, using `framer-motion/mini` for short 320ms native Web Animations API entrances. Official Motion React documentation on LazyMotion/reduced motion and the installed package exports/types were inspected. No component framework migration. Installation audit reported **0 vulnerabilities**.
- Shared `useEntrance` animates the existing route container without keying/remounting the scientific workspace; cleanup stops animations and removes inline styles. Respects initial and changing reduced-motion preferences. Hero and auth use the same hook. Lesson completion and grouped scroll reveals are brief, one-shot feedback.
- Shared original `QuantumMark` unifies the public brand and application sidebar. The auth visual reuses the existing bounded canvas membrane; inputs and text remain independent of deformation.
- Added browser instrumentation for the membrane: it changes geometry near the pointer, settles, and stops rendering while idle, offscreen or under reduced motion. Manual local samples recorded **0 idle frames, 22 pointer-response frames, 0 settled frames, 0 offscreen frames, 0 reduced-motion frames** across the sampled intervals; no DOM animations remained running after settling. This is a behavior check, not a cross-device GPU benchmark.
- Reviewed 1440px desktop, 768px tablet, 390px mobile and 320px narrow layouts. Final 28-screen capture sweep of Home/Login/Dashboard/Lab/Learn/Algorithms/Progress reported **no document overflow and no page exceptions**. Inspected final home/dashboard desktop, auth/Lab/algorithm tablet, and home/curriculum mobile captures.
- A rendered computed-color spot check identified faint supporting labels and circuit placement symbols; these were darkened. Real State Explorer and all four algorithm result screens were also checked: the Bloch camera hint was darkened, and the primary hover surface refined to `#9D7DF0` for **4.69:1** contrast with ink. Also fixed a 320px math-symbol line break. This complements keyboard and reduced-motion tests; it is not a complete WCAG conformance certification.
- Final representative screenshots are `/tmp/qlp-final-{home,login,dashboard,lab,learn,algorithms,progress}-{1440,768,390,320}.png`. They are local review artifacts, intentionally not committed. Earlier screenshots may predate minor final contrast refinements.
- Full-page composition and a real selected optimizer evaluation were reviewed in `/tmp/qlp-final-home-full-1440.png` and `/tmp/qlp-final-convergence-detail.png`.
- React best-practices review influenced the implementation: preserve lazy feature routes and existing workspace mounts, use expected-owner validation and cancellation for new reads, and keep animation frame state outside React with explicit cleanup.
- TypeScript and production build passed after the motion/test additions. Main bundle: **390.78 kB / 115.86 kB gzip**, versus 382.55 / 112.87 kB before Motion. Feature routes remain lazy; no remote fonts or WebGL dependency.

## Changed files

Paths below are relative to the repository; no backend, migration, policy or environment file was modified.

- Documentation: `docs/UI_UX_POLISH.md`.
- Entry/metadata/dependencies: `frontend/index.html`, `frontend/public/favicon.svg`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/App.tsx`.
- Shared workspace: `frontend/src/app/{AppShell.tsx,Pages.tsx,QuantumVisual.tsx,QuantumMark.tsx,LearningActivity.tsx,useEntrance.ts,design-system.css,studio.css,studio-learning.css}`.
- Public experience: `frontend/src/public/{Brand.tsx,Home.tsx,SoftSurface.tsx,public.css}`.
- Auth/account presentation: `frontend/src/auth/{AuthPages.tsx,auth-pages.css,AccountPage.tsx,AccountProgressPanel.tsx,useAccountOverview.ts}`.
- Scientific workspace: `frontend/src/lab/{CircuitLab.tsx,GatePanel.tsx,StateExplorer.tsx,QuantumStateViews.tsx,BlochSphere.tsx,lab.css,studio-lab.css}`.
- Algorithm studios: `frontend/src/algorithms/{Algorithms.tsx,AlgorithmLesson.tsx,VariationalMotif.tsx,studio-algorithms.css}`, `frontend/src/variational/{Variational.tsx,VariationalResults.tsx}`.
- Tutor presentation: `frontend/src/tutor/{TutorPanel.tsx,TutorProvider.tsx,tutor.css}`.
- Browser coverage: `frontend/e2e/{accounts,algorithms,app-shell,challenges,foundations,public,state-explorer,variational}.spec.ts`.

## Final regression

- Production build includes `tsc --noEmit`; passed.
- Built-asset preview on local port 5175: **12 direct routes loaded without page exceptions or overflow**. Real homepage Bell trace returned 50/0/0/50 percent in canonical basis order. Narrow-screen ket remains on one line. Screenshot: `/tmp/qlp-production-bell-1440.png`.
- Chromium touch emulation at 390px: tap-only Bell execution and trace steps, tap navigation to Lab, and native page scrolling passed. This supplements viewport/keyboard tests, not physical-device testing.
- Initial complete browser run: **226 passed / 1 failed**. The new membrane test sampled before the second asynchronous initialization draw, rather than after settling. It now explicitly waits for a stable initialization interval, then independently asserts idle work, pointer response, spring settling, offscreen suspension and reduced motion. **Five consecutive repetitions passed** after correction; no application change was needed for this timing issue.
- Final clean complete browser suite: `npm run test:e2e` — **227/227 passed in 8.7 minutes**, one worker, no retries. This includes public/auth, owner isolation, learning journeys, challenge grading, all gate/code workflows, both simulators, trace playback, reduced motion, tutor grounding with an explicit provider double, and real bounded variational jobs.
- Outage tests deliberately stop their own isolated API on port 8001; their proxy-error log entries are expected test evidence, not failures of the owner's API on port 8000.
- Backend: `.venv/bin/python -m pytest -q` — **2,148 passed in 54.66s**.
- Local database/RLS tests: `node --test tests/database.test.mjs tests/account-progress.test.mjs` — **14 passed**, including owner isolation, anonymous denial, canonical Bell persistence, immutable retries and migration rollback behavior.

## Demo readiness and remaining limits

- Local preview: `http://127.0.0.1:5173/`. Homepage → Run Bell experiment → Start building → State Explorer is the shortest scientific demo. Algorithms, four foundation lessons and eight challenges remain available to guests.
- If services need restarting, run `npm run dev -- --host 127.0.0.1 --port 5173` from `frontend`; from `backend`, use `.venv/bin/python -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000 --reload`. Never use `app.main:app`.
- Existing environment configuration is untouched. Confirm hosted auth/email callbacks with the owner's own account before a hosted presentation; local SDK/service-double tests do not prove hosted Supabase configuration. No hosted account data was changed for this milestone.
- Live paid AI remains disabled/unavailable. No unconfigured Google/GitHub buttons were added. The contextual drawer, learning activities and circuit suggestions retain their existing contracts.
- Numerical results remain local ideal simulations, not hardware execution. Trace motion steps between real snapshots; the ornamental membrane and marked conceptual illustrations are not simulation output.
- Saved account records and session-local activity remain explicitly separate; dashboard milestones reflect this tab's evidence and do not silently import account progress.
- Visual checks used installed Chromium on this machine. No Safari/Firefox, physical-device, assistive-technology or full GPU benchmark claim. Keyboard, focus, touch-friendly controls and reduced-motion paths were exercised where documented.
- No deployment or push performed; branch target must be confirmed before publishing. Main is untouched. Review artifacts and test/build outputs remain ignored or under `/tmp`.
- Temporary production-preview process on 5175 was stopped after verification. The existing development preview on 5173 and backend on 8000 were left running.

## Focused follow-up: homepage hero clarity

- Started from clean committed state `6767625` on `feat/ui-polish-sih-2026`. This follow-up changes only the homepage hero's presentation plus its tests and this record. No other page, palette token, motion implementation, quantum visual, API, backend, authentication or Supabase behavior changed.
- Category label: **QUANTUM LEARNING PLATFORM**. Primary headline: **Learn quantum computing by building it.** Supporting copy explicitly names qubits, gates, circuits, algorithms, interactive simulations and visual experiments.
- Primary action: **Build your first circuit**, retaining the existing free-Lab destination. Secondary action: **See how learning works**, retaining the existing approach-section anchor. Guest reassurance sits directly below the actions.
- **Big ideas. Small qubits. Your move.** remains as a quieter brand signature beneath a subtle separator. Information order is category → learning promise → concrete capabilities → action → brand personality. The existing font, lavender emphasis, membrane and real Bell experiment remain intact.
- Adjusted hero-only type sizing/line breaks, copy measure and spacing. Mobile CTAs stack, with a larger primary touch target; the headline, supporting copy and primary action are visible without scrolling at the reviewed phone sizes. No claim of a conducted five-second user study.
- Actual running-app captures checked at 1440, 1280, 1024, 768, 390 and 320px: no document overflow, page exceptions or console errors. Desktop, tablet, 390px and 320px screenshots visually inspected. Final captures: `/tmp/qlp-hero-clarity-final-1440.png`, `/tmp/qlp-hero-clarity-final-390.png`, `/tmp/qlp-hero-clarity-final-320.png`.
- Verification for this follow-up: `npm run build` (including TypeScript) passed; `npm run test:e2e -- public.spec.ts` — **10/10 passed in 21.5s**. New tests verify hierarchy, retained tagline, keyboard focus order, section navigation and Lab entry at four widths. Existing real Bell trace/error handling, standalone auth layouts and membrane idle/offscreen/reduced-motion checks also passed. The entire 227-test suite was not rerun for this copy/layout-only follow-up.
- Changed files: `frontend/src/public/Home.tsx`, `frontend/src/public/public.css`, `frontend/e2e/public.spec.ts`, `docs/UI_UX_POLISH.md`.

## Focused follow-up: chart animation performance

- Approved after the performance-only audit, starting from clean checkpoint `eca0541312f9aa363a458ee70fa5a3082eb867d5` on `feat/ui-polish-sih-2026`. Scope is the existing probability, sampled-count and amplitude fills only. No palette, layout, navigation, Framer Motion, membrane, Bloch interaction, dependency, API, backend or authentication changes.
- Replaced per-frame width/left changes with fixed-size fills and animated rounded `clip-path: inset(...)` reveals. Clipping was chosen over a simple scale transform to preserve the rounded ends. Probability and count fills share a small stateless renderer. Amplitude insets reproduce the old left/right endpoints, including signed real/imaginary values; numerical labels, titles, zero axis and negative-state colors remain unchanged.
- Probability/count timing remains 400ms with `cubic-bezier(.2,.7,.2,1)`; amplitudes remain 350ms with `ease`. Existing reduced-motion rules disable these transitions. No RAF loop, new React state, permanent `will-change` hint or GPU-acceleration assumption was introduced. The React performance checklist guided reuse of the stateless fill rather than adding per-frame state or unnecessary memoization.

Repeated production-build Bell trace measurements in installed Chromium 153, headless, 1440×1000, DPR 2, with 500ms between step changes:

| Interaction | Layout passes before → after | Layout time before → after | Total main-thread task time before → after |
| --- | ---: | ---: | ---: |
| 12 probability changes | 304 → 12 | 27.36ms → 5.24ms | 245.36ms → 223.51ms |
| 6 amplitude changes | 133 → 6 | 9.14ms → 2.35ms | 117.39ms → 106.94ms |

- This removes roughly 95–96% of layout passes in these sequences; it does **not** make the whole application 95% faster. Total task time fell approximately 9% in these samples. CSS style/paint work remains, so no claim of compositor-only rendering. React root commit counts stayed at 24/12 respectively; no sampled RAF interval exceeded 25ms. Headless callback pacing is not a physical-device GPU/FPS guarantee.
- Added three browser regressions: actual backend trace values across zero/unit/tiny/positive/negative/imaginary components; preserved transition properties/timing with a layout-pass budget; and actual sampled counts divided by shots. An initial assertion was adjusted for Chromium's computed-percentage serialization precision, with a tolerance well below one CSS pixel; displayed scientific values were not rounded or changed by the fix.
- Verification: `npm run build -- --outDir /private/tmp/qlp-chart-fix-eXgBwC/fixed-dist` and a final `npm run typecheck` passed. Three focused tests passed, followed by **128/128 browser tests in 4.3 minutes** across `state-explorer`, `circuit-lab`, `code-mode`, `simulators`, `algorithms`, `foundations` and `lesson`. Tests ran against the production assets through a temporary test-server configuration, using each spec's existing isolated application-factory backend on port 8001. The owner's services were not restarted. No complete auth/account/variational/backend-suite rerun is claimed for this rendering-only change.
- Captured 30 before/after chart pairs (five real trace states × two charts × 1440/390/320px). All paired dimensions matched; no document overflow or page exceptions. Reviewed representative desktop/mobile fills, tiny and signed amplitudes, full workspaces, and a frozen 175ms sign-change animation midpoint. Rounded clipping produces minor edge anti-aliasing differences, not pixel-identical screenshots; fewer than 0.67% of pixels differed in each cropped pair. No layout, text or design changes were introduced.
- Evidence directory: `/private/tmp/qlp-chart-fix-eXgBwC/`. Measurements: `measurements.json`; visual comparisons: `visual-comparison.json`. Reviewed captures include `before-1440-probability-2.png`, `after-1440-probability-2.png`, `before-390-amplitudes-3.png`, `after-390-amplitudes-3.png`, `after-1440-amplitudes-1.png`, `after-1440-workspace.png`, `after-320-workspace.png`, and both `*-amplitude-midpoint.png` files. Artifacts, temporary configurations and build/test outputs are not committed.
- Changed files: `frontend/src/lab/{QuantumStateViews.tsx,ResultsPanel.tsx,lab.css,studio-lab.css}`, `frontend/e2e/state-explorer.spec.ts`, and this document. Homepage/algorithm-specific decorative bars remain out of scope. No push or deployment performed.
