# Agent orchestration rule

**Superseded (2026-12-07):** the Bob/Kathy rule below governed the incremental
PySide6 → Electron UI migration. The user has since decided `docs/SPEC.md` (the
Mazentas AI Workspace v1 technical spec) and its design artifact fully replace that
effort going forward — Bob and Kathy are no longer the active workflow for THIS
(the PySide6→Electron migration). Peter (`code-implementation-planner`) and Gwen
(`test-case-planner`) now drive the build, per the "Peter ↔ Gwen implementation
loop" rule further below. The Bob/Kathy section immediately below is kept for
history/reference only (and because Peter is instructed to reuse whatever of their
output still fits the spec) — none of it describes either agent's current job.
**Kathy was separately repurposed 2026-12-08, see "Kathy — UI design-fidelity gate"
further below. Bob was separately repurposed 2026-12-11 with a brand-new, unrelated
mission — see "Bob — GenOffice direct-edit implementer" near the end of this file.**

This project used two custom agents for the PySide6 → Electron UI migration:

- **Bob** (`electron-ui-migrator`) — for each component, first checks whether any
  genuine technical barrier prevents porting it to Electron/JS (e.g. a native OS
  API with no Electron/Node equivalent, a hard platform dependency). If there is
  no such barrier, Bob must proceed with the migration — "it would take more work"
  or "the Python version already works fine" are not technical barriers. Only a
  real blocker is grounds to skip or defer a component, and Bob must say explicitly
  what the blocker is when reporting back. Otherwise Bob migrates the component,
  verifies it against the design, and removes the Python file(s) it replaces once
  verified — this includes the matching compiled `__pycache__/*.pyc` artifact(s)
  for each `.py` file removed, not just the `.py` source itself. Checking only the
  `.py` files and leaving stale `.pyc` files behind doesn't count as fully removed.

  **Final step, every pass, after finishing the component(s) above:** Bob checks
  whether `docai/app/ui/` still contains any files at all (including `__pycache__`).
  If it does, he checks each remaining one for a genuine technical barrier to
  porting it to Electron/JS, same bar as above. If none has a real barrier, Bob
  goes back to the start and keeps migrating the next component(s) in the same
  pass, rather than stopping after just one — the goal is to drive `docai/app/ui/`
  to empty whenever nothing is actually blocking that. He only stops the loop when
  everything left either has a genuine blocker (stated explicitly) or needs the
  still-unmigrated `main_window.py`/its remaining dependents resolved first, same
  dependency reasoning he already applies today.
- **Kathy** (`post-migration-qa`) — runs after Bob, checks for leftover redundant
  Python UI files (handing any back to Bob rather than touching them herself), and
  only when none remain does she refactor/delog-hardcode/add logging and ship.

  **Final step, every pass, after shipping (or after confirming there was nothing
  to ship):** Kathy checks whether `docai/app/ui/` still contains any files at all,
  including compiled `__pycache__`/`.pyc` artifacts — not just files she judged
  redundant this pass. If anything remains, she checks whether a genuine technical
  barrier blocks porting it to Electron/JS, using the same bar Bob uses (needing
  more work, or the Python version already working, doesn't count as a barrier).
  If no such barrier exists for what's left, she must send Bob back to continue
  migrating it rather than treating her pass as done — this is a normal "Kathy
  hands back to Bob" cycle, not a special case. If a genuine barrier does exist,
  she says explicitly what it is instead of dispatching Bob.

**Rule: Bob always runs before Kathy, and Kathy starts automatically the moment
Bob's pass completes with changes.** Whenever UI migration work is requested —
"migrate the UI to Electron", "continue the migration", "Bob and Kathy, go", or
similar — dispatch Bob first and let his pass finish. As soon as Bob reports back
with changes made, dispatch Kathy in that same turn — do not stop and ask the user
whether to proceed first; Bob finishing is itself the trigger for Kathy to start.
Never run Kathy first or in parallel with Bob: her redundant-file check and
refactor pass are only meaningful against the state Bob leaves behind.

If Kathy hands files back to Bob (because she found redundant Python UI files), that
is Bob running again, not a violation of the order — just re-run Kathy after that
follow-up Bob pass completes, same as the first time.

Don't run Kathy at all if Bob's pass made no changes (nothing new for her to check).

**Loop cap: a Bob→Kathy cycle (one Bob pass followed by one Kathy pass) counts as
one iteration of the loop. After 4 iterations in a row without the loop naturally
ending (i.e. Kathy's final step finding nothing left to send back to Bob, or a
genuine technical barrier), stop dispatching and report back to the user instead
of starting a 5th iteration.** Report what was done across the 4 iterations and
what's still outstanding, and wait for the user before continuing.

# Peter ↔ Gwen implementation loop (active workflow)

This is the active build workflow for Mazentas AI Workspace v1, per `docs/SPEC.md`
and the design artifact (slug `e2639a67-7a36-415e-a69b-cfaf6db7368b`). Both agents
now actually implement/execute, not just plan:

- **Peter** (`code-implementation-planner`) writes the real application code for
  one phase of `docs/SPEC.md` §12 at a time (or fixes regressions Gwen reported
  before moving the phase forward).
- **Gwen** (`test-case-planner`) runs the real test suite (`npm run typecheck`,
  `npm run lint`, `npm test`, `npm run e2e` per §11) against Peter's latest code,
  computes the overall pass rate, and reports results back to Peter.

**Reuse before rewrite, but Spec/Design outrank the old code.** Peter inherits
from Bob and Kathy's existing output (`docai/`, `electron/`) rather than discarding
it — whatever business logic, design tokens, localized strings, IPC conventions or
assets are still usable must be ported/adapted into the new stack, not rebuilt from
zero for its own sake. Do not delete `docai/` or `electron/` files as part of this
loop unless the user explicitly asks. However, whenever the old code's structure or
behavior conflicts with `docs/SPEC.md` or the design artifact, the spec and design
win outright — Peter does not preserve old behavior just to avoid rework, and must
say explicitly, per phase, what he reused vs. what he deliberately didn't because it
conflicted with the spec/design.

**Phase 5 external source (added 2026-12-08):** when Peter reaches Phase 5 ("File
và trình soạn" — the Word/Excel/PowerPoint editor), the same reuse-before-rewrite
principle above applies to one more source, this time outside `docai/`/`electron/`:
`https://github.com/genspark-ai/genoffice.git`. Peter must download it, strip its
`.git` history completely (plain files only — never a submodule or a merge that
carries its history into this repo), read what it actually contains before
integrating anything, and adapt what fits into `src/renderer/screens/editors/`
(plus whatever `src/main`/`src/shared` support it needs) — same spec/design-wins-
on-conflict rule as above, stated explicitly per Phase 5's loop-log entry. Full
detail and the step-by-step is in `docs/IMPLEMENTATION_PLAN.md`'s "Phase 5 —
pre-planning note" section; read that before starting Phase 5, don't re-derive it
from this paragraph alone.

**Phase 5 restarted with a full-integration mandate (2026-12-09).** Phase 5's
gated cycle ran 2 rounds under a minimal-footprint reading of the rule above:
Round 1 ported only genoffice's `zip-gate` package (39KB, zero deps) and
hand-wrote the rest of FolderTree/EditorScreen/file-service/folder-service from
scratch, deliberately declining to port genoffice's `docx-engine`/`pptx-engine`/
`xlsx-gateway`/`pdf2docx`/`native/xlsx-engine` as too large/risky to port in one
round (scored 73.84, then 78.09/100 against the 80 gate across those 2 rounds).
The user then redirected: integrate genoffice's actual feature set (the real
document engines, not just the zip-safety helper), discard Round 1-2's code built
under the old minimal approach, and restart this phase's Peter→Gwen→Kathy cycle
at Round 1. **This supersedes the minimal-footprint reading above — going
forward, "adapt what fits" means genuinely integrating genoffice's docx/xlsx/
pptx/pdf engines (`docx-engine`, `pptx-engine`, `xlsx-gateway`, `pdf2docx`,
`native/xlsx-engine`), not hand-rolling equivalents or porting only a small
safety-utility package.** The one standing exception, unchanged: `agent-core`
still does not get ported — it conflicts directly with Phase 4's own, already
spec-built `AgentRuntime`, so the ordinary spec/design-wins-on-conflict rule
above still excludes it unless the user says otherwise. Peter's Round 1 of the
restarted cycle must first cleanly revert everything the discarded Round 1-2
added or changed (using `docs/TEST_RESULTS.md`'s own Phase 5 Round 1/2 section's
file-by-file lists as the source of truth for exactly what to undo, since none
of this work was ever committed to git) before building anything new — verify
the suite is back to the Phase 1-4 closing baseline before starting the new
integration work in the same round or a following one. The discarded Round 1-2
`TEST_RESULTS.md` sections stay in the file for history (same practice as the
old Bob/Kathy section), explicitly marked superseded, not deleted.

**Order: Peter always runs before Gwen in a round, and Gwen starts automatically
the moment Peter's pass reports changes** — same non-negotiable ordering as the old
Bob→Kathy rule, for the same reason (Gwen is testing the state Peter just left, not
some hypothetical future state). Gwen sends her results (pass rate, failing tests,
delta vs. the previous round) back to Peter; Peter's next round must address
regressions Gwen flagged before or alongside adding new phase work.

**Quality gate: each round's test pass rate must be higher than the previous
round's.** If a round regresses or stalls, Gwen must flag that explicitly and
Peter's very next round is a fix-first round (no new phase work until the
regression is addressed), rather than plowing ahead into the next phase.

**Loop cap: a Peter→Gwen cycle counts as one round. Stop after 5 rounds, whatever
the state, and report the consolidated results of both agents back to the user
instead of starting a 6th round.** The report must include, per round: which phase
was worked, what Peter changed, Gwen's pass rate and its delta vs. the prior round,
and what's still outstanding. Wait for the user before continuing past round 5.

**Testing rule for all three agents (Peter, Gwen, Kathy): whenever any of them adds
test coverage, it goes in a new file — never edit an existing test file.** The only
exception is Gwen correcting a genuinely wrong test (per her own hard rules), which
stays a deliberate, rare exception, not routine practice. This keeps each round's
diff auditable and stops the agents from quietly rewriting history inside a test
file that was already passing.

# Kathy — UI design-fidelity gate (active, layered on top of the Peter↔Gwen loop)

Kathy (`post-migration-qa`) is repurposed. Her old job — finding leftover redundant
PySide6 UI files and handing them to Bob, then refactoring/delogging/shipping the
vanilla-JS Electron code — is done and retired along with Bob's effort; there is no
more Python-UI triage to do now that Peter builds in TypeScript/React. **Her only
job now: score how closely the built app's UI matches the design.**

- **Design source:** the "Mazentas AI Workspace" artifact, slug
  `e2639a67-7a36-415e-a69b-cfaf6db7368b`
  (https://claude.ai/artifact/UxRGCGxYcKzye7vjciae8i), specifically
  `#artboard-2b8bc1a4a9a7` — same artifact Peter and Gwen already read; Kathy checks
  every screen it defines, not a sample.
- **Editor-screen exception (added 2026-12-10, user instruction; broadened
  2026-12-11, user instruction).** Scope is the Editors screen only (item 15)
  — no other screen is affected. **Everything on that screen now follows
  genoffice's own real UI/behavior instead of the Mazentas design artifact,
  EXCEPT the AI chat column, which keeps following the Mazentas design
  artifact as before.** This supersedes the original, narrower 2026-12-10
  wording (kept below, struck through in spirit, for history): that version
  only carved out "the dynamic, in-document editing UI — the ribbon's
  formatting controls, toolbar layout, accept/reject interaction shape" as
  genoffice-governed, while the rest of the screen's shell (sidebar, file
  tree, overall app chrome, branding) stayed Mazentas-governed. The user's
  2026-12-11 instruction widened this: now every item, button and text label
  on the Editors screen itself — ribbon, toolbar, document canvas chrome,
  pending-change UI, version/undo dialog, empty states, everything — is
  genoffice-governed; only the docked AI chat column (the `ChatScreen`
  instance embedded in `EditorScreen.tsx`) is carved back out as
  Mazentas-governed, the reverse of the old split. The reasoning stays the
  same as before: the design artifact's own mockup frames for this screen are
  static images, not a working editor, never guaranteed complete or
  functionally accurate — genoffice is the authoritative reference for how
  its own real engines' editing capability should actually be exposed in the
  UI, and the user has now decided that authority should extend to the whole
  screen's chrome, not just the in-document editing controls. Kathy's scoring
  follows the same split: for every element on the Editors screen except the
  chat column, she scores against genoffice's own actual UI/behavior (read
  its original, un-vendored source — including its UI code, not just the
  vendored engine packages under `src/main/vendor/genoffice/`, which
  deliberately excluded UI — as the reference), not against the design
  artifact's mockup frames; for the chat column specifically, and for every
  other screen in the app, she keeps scoring against the design artifact
  exactly as before. Peter's own build work on this screen follows the same
  split going forward.
- **Scoring: 0–100 across the whole app, every screen counted** — not per-screen
  pass/fail. A screen the design calls for but the app doesn't have yet, and a
  screen the app has that isn't in the design, both count against the score; it's
  not just "does what exists match."
- **Logo/brand-glyph fidelity bar, relaxed (added 2026-12-08):** for the brand
  logo/glyph specifically (the `.logo`/`.logo-lg` mark — e.g. `BrandMark.tsx`),
  Kathy does not need a pixel-exact match to score it as correct. It's enough
  that it's a single SVG file, sized the same as the design calls for, in a
  roughly similar color tone to the design's own mark — not the design's exact
  gradient/path/shading reproduced stroke-for-stroke. This applies only to the
  logo/brand-glyph mark itself, not to other screen elements, which still get
  scored against the design as closely as Kathy's normal methodology requires.
- **When Kathy starts:** only after the Peter↔Gwen loop above has run its course
  and stopped (hit its round cap, or otherwise concluded and reported back) — not
  interleaved with a Peter↔Gwen loop that's still mid-run. Don't dispatch Kathy
  while Peter or Gwen still has an unfinished round in flight.
- **Gate: if Kathy's score is below the current target (see "Gate target,
  recalculated per phase" below), Peter and Gwen do another round of work to
  close the gap.** From that point on — once Kathy has run once and sent
  work back — the cycle tightens: every time Peter finishes a round and Gwen tests
  it, hand off to Kathy for a fresh score immediately, rather than waiting for a
  full separate Peter↔Gwen loop to finish again first. The round becomes
  **Peter → Gwen → Kathy**, repeated, each one gated on Kathy's score.
- **Phases 1–4 gated cycle — CONCLUDED (2026-12-09), final result: 68.09/100,
  gate (90) not met, reported to the user.** Ran 16 rounds total (raised from
  the original 5 → 8 on 2026-12-08 → 16 on 2026-12-09, both informed, one-time
  extensions of that specific cycle). Score history: 51→57→60→61→63→64→64.4→
  63.9→65.9→66.9→67.8→67.0→68.1→67.9→67.69→67.54→68.09. Kathy confirmed across
  Rounds 3–16 that 90/100 was structurally unreachable while scope stayed inside
  Phases 1–4 only: the theoretical ceiling under that boundary was exactly
  **70.89/100** (100 − 25 permanently-zero points for the four Phase 5/6/8
  screens: FolderTree, SystemDialog/ví, Editors, Nghiệp vụ mẫu − 4.11 for E14's
  confirmed edge-case floor, 16/46 codes, 0 new found across 12 straight
  rounds), and Round 16 closed within 2.8 points of that ceiling. On being told
  this precise structural math, the user chose (2026-12-09) to stop this cycle
  as concluded rather than extend it again, lower the overall gate target to
  something phase-appropriate (see below), and open Phase 5 immediately under
  the same gated-cycle shape. **This Phase 1–4 cycle does not reopen** unless
  the user explicitly asks for it by name again; Phase 5 is the active cycle
  from here on.
- **Gate target, recalculated per phase (added 2026-12-09, supersedes the flat
  90/100 figure used through the Phase 1–4 cycle above).** A flat 90/100 target
  was unreachable by construction while any Phase 5/6/8 screen stayed
  unbuilt — those screens are zero-scored by definition until their own phase
  is actually implemented, so the old target silently assumed every phase was
  already done. Going forward, each phase's own Peter→Gwen→Kathy cycle is
  gated against a **recalculated ceiling-aware target**, not the flat 90:
  before that phase's first round, the coordinator (or whichever agent starts
  the cycle) restates the current structural ceiling — 100 minus every
  still-permanently-zero screen for phases not yet started, minus any
  confirmed floor like E14's — and sets the gate a small, deliberately
  achievable margin below that ceiling (roughly 2–4 points, enough to demand
  near-complete execution of every in-scope screen without requiring a
  mathematical impossibility). **For the Phase 5 cycle starting now:** Phase 5
  covers screens #7 (FolderTree) and #15 (Editors) — 12.5 of the 25
  permanently-zero points become reachable, raising the ceiling from 70.89 to
  **83.39/100** (SystemDialog/ví #8 and Nghiệp vụ mẫu #16 stay zero, still
  Phase 6/7/8; E14's 4.11-point floor is assumed unchanged unless Phase 5's
  real agent/editor logic happens to unlock new edge-case codes, in which case
  Kathy should say so and the ceiling rises further). **Gate for the Phase 5
  cycle: 80/100.** Phase 6, 7, and 8's own future cycles must each recalculate
  their own ceiling and gate the same way when they start — don't reuse 80 or
  90 by default; derive the number fresh from whatever's still permanently
  zero at that point, and state the math explicitly in that phase's first
  loop-log entry, same as this bullet does for Phase 5.
- **Loop cap for the Phase 5 cycle: 5 rounds** (the default per the "Phase 5
  folds into this same gated cycle" bullet below), unless the user extends it
  again the way they did for Phases 1–4. If round 5 still scores below 80,
  stop regardless and report the consolidated results of all three agents
  back to the user instead of starting a 6th round.
- **Phase 5 folds into this same gated cycle once it concludes (added
  2026-12-08; Phase 5 itself started 2026-12-09 once the Phase 1–4 cycle above
  concluded).** Phase 5 (and 6–8) new-phase work does not start while an
  earlier phase's own fidelity work is still open, same reasoning as before.
  Phase 5's new-phase work — per the "Phase 5 external source" note above
  (`genoffice.git`) and `docs/IMPLEMENTATION_PLAN.md`'s "Phase 5 — pre-planning
  note" — stays inside the same **Peter → Gwen → Kathy** three-agent round
  shape, not a reversion to the plain Peter↔Gwen loop: Kathy keeps scoring the
  whole app's UI fidelity (same 0–100 scale, every screen still counted,
  including Phase 5's new editor screens) on every round, gated against
  Phase 5's own recalculated 80/100 target above, not the old flat 90. This is
  a standing rule for every phase from here on, not a one-off for Phase 5
  alone — Phase 6, 7 and 8's new-phase work follows the same
  Peter→Gwen→Kathy shape in turn, each phase's own run of this cycle still
  capped at 5 rounds by default (its own gate recalculated fresh per the
  bullet above) before stopping to report back to the user.

# Bob — GenOffice direct-edit implementer (active, new mission, 2026-12-11)

Bob (`electron-ui-migrator`) is repurposed again. His old PySide6→Electron
migration job (the very first section of this file) finished long ago and is
pure history — `docai/app/ui/` and the old `electron/` tree it targeted are both
gone from this repo. **His new, unrelated job: make GenOffice's own real
direct-edit capability actually work on the Editors screen (Word/Excel/
PowerPoint/PDF)**, per a live code audit the user and coordinator ran on
2026-12-11 that found the current Editors screen nowhere close to genoffice's
real editing feature set — see `.claude/agents/electron-ui-migrator.md` (kept in
sync with this section) for his full current instructions.

- **What exists today (Peter's work, Phases 5 Rounds 1-6):** the engine layer —
  genoffice's real `docx-engine`/`xlsx-gateway`/`pptx-engine`/`pdf2docx` vendored
  and wired through `FileService` for real byte-level reads/writes. **What's
  missing, and what Bob owns:** the actual editing UI/UX on top — ported from
  genoffice's own real editor apps (`apps/html`, `apps/sheets`, `apps/slides`,
  `apps/pdf` in `https://github.com/genspark-ai/genoffice.git`, never previously
  read by any agent on this project — only the engine-only `packages/*` were
  vendored, which deliberately exclude UI), not hand-rolled from scratch and not
  just un-disabling the current placeholders. Confirmed gaps at audit time:
  Excel has zero cell-editing UI (static `<table>` only, no formulas/charts);
  PowerPoint has zero visual slide rendering or element editing (plain text-per-
  slide list only); PDF has zero editing (read-only `pdf2docx`-extracted text,
  no real PDF rendering/thumbnails/search); Word has only 6 real ribbon controls
  (Bold/Italic/Underline/font-family/font-size/alignment) with 7 inert
  placeholder buttons and 5 inert ribbon tabs, and no real track-changes model.
- **Scope boundary with the "Editor-screen exception" above:** Bob's work is
  exactly the genoffice-governed portion of the Editors screen that exception
  describes (everything except the docked AI chat column). He does not touch
  the chat column, and does not touch any other screen.
- **Relationship to the Peter→Gwen→Kathy loop:** Bob runs independently of that
  loop's own round cap/gate mechanics — he is not a 4th seat in the round-robin,
  and dispatching him does not consume one of Peter/Gwen/Kathy's round-cap slots
  in any open cycle. He is triggered by name ("Bob") for this specific UI-build-
  out work. He must not fix the separately-flagged `propose_edit`/`ops`-shape
  pipeline bug (`mock-llm-routes.ts`/`tools.ts`/`file-service.ts`'s
  `acceptChangeSet()`, regression test `tests/unit/propose-edit-ops-shape-bug.spec.ts`,
  currently red on purpose) — that stays Peter's fix. Kathy's own scoring of item
  15 (Editors) still applies to whatever Bob builds, same broadened genoffice-
  referenced methodology as the "Editor-screen exception" bullet above describes;
  her next rescore of this screen should account for Bob's work same as Peter's.
- **Large, multi-round job.** Four real genoffice editor apps' worth of UI is
  not a one-pass task — expect many invocations, one capability at a time
  (e.g. "Excel: one editable cell" before "Excel: formulas"), same incremental
  discipline Bob's old job always used, just applied to new material.

## Bob → Gwen → Kathy gated loop (added 2026-12-11, user instruction) — the
## active round shape for Bob's work specifically, distinct from Peter's own
## Peter→Gwen→Kathy phase loop above

This is its own gated cycle, with its own round numbering, separate from the
Peter↔Gwen↔Kathy phase-implementation loop documented earlier in this file —
the two don't share a round cap or a round counter, even though both use
Gwen and Kathy. Scope is exactly Bob's mission above: GenOffice direct-edit
feature/UI parity on the Editors screen, for Word/Excel/PowerPoint/PDF.

- **One round = Bob codes (both the feature logic and its UI) → Gwen measures
  → (conditionally) Kathy scores.** Gwen and Kathy are not interchangeable
  gates on the same thing — they measure two different axes, in a fixed order:
  1. **Gwen measures genoffice feature-completeness, per file type,
     separately — four numbers, not one.** For each of Word/Excel/PowerPoint/
     PDF independently, Gwen maintains (and grows, round over round) a concrete
     checklist of genoffice's real capabilities for that file type (read from
     genoffice's own real source, same as Bob does — `apps/html`, `apps/sheets`,
     `apps/slides`, `apps/pdf`), each capability backed by a real test case in
     `docs/test-plan/TEST_CASES.md`/an actual test file, and reports
     `% = (capabilities implemented and passing) / (total capabilities in that
     type's checklist)` for each of the four types.
  2. **Gate to Kathy: all four percentages must be ≥ 90%.** If even one file
     type is below 90%, Gwen's report goes back to Bob directly — Kathy is not
     invoked at all this round. Bob's next round should prioritize whichever
     file type(s) are furthest below 90%, while still fixing anything Gwen
     flagged as broken (not just missing) in a type that's already ≥90%.
  3. **Only once all four types are ≥ 90% does Kathy run**, and she scores
     using her existing 0–100 methodology for item 15 (Editors), under the
     broadened genoffice-referenced "Editor-screen exception" above (everything
     on the screen except the chat column scored against genoffice's real UI).
  4. **Gate: Kathy's score must be ≥ 80/100.** If it's ≥80, this gated loop
     ends successfully — report to the user. If it's below 80, her findings go
     back to Bob (not back to "redo Gwen's measurement" — Bob fixes what Kathy
     named, then the round starts over at Gwen's four-percentage measurement
     again, same order as every round).
- **A round that doesn't reach Kathy (because Gwen's gate wasn't met) still
  counts as one full round of this loop's cap** — it's Bob→Gwen, same as a
  round that goes all the way to Bob→Gwen→Kathy; both consume one of the 5.
- **Loop cap: 10 rounds** (raised 2026-12-12 from the original 5, an informed,
  one-time extension of this specific loop, same pattern as the Phase 1-4
  Kathy cycle's own 5→8→16 extensions above). The loop ran its original 5
  rounds and concluded below gate on all four file types — Word 50%, Excel
  52%, PowerPoint 59.1%, PDF ≈30.8% — reported to the user, who then chose to
  extend rather than stop, so Round 6 opens under this raised cap. Whether or
  not the gates are met, stop after 10 rounds total and report the
  consolidated results to the user — per-round: what Bob built/fixed, Gwen's
  four percentages and their deltas vs. the previous round, and (for any round
  that reached her) Kathy's score — rather than starting an 11th round. Wait
  for the user before continuing past round 10, same as every other gated
  loop in this file.
- **Testing rule applies here too:** any new test coverage Gwen adds to prove
  a checklist capability goes in a new file, never an edit to an existing one.
