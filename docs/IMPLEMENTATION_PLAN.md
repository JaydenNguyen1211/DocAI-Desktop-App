# Mazentas AI Workspace — Implementation Plan

Source of truth for scope: `docs/SPEC.md` §12 (8-phase roadmap). Source of truth
for UI: design artifact `e2639a67-7a36-415e-a69b-cfaf6db7368b`
(https://claude.ai/artifact/UxRGCGxYcKzye7vjciae8i).

**Architecture-fork status: RESOLVED.** The user has confirmed that SPEC.md's
8-phase plan (TypeScript strict, Electron Forge + Vite, React, Zustand, SQLite
via better-sqlite3/Drizzle, Mazentas Gateway, no Python anywhere) **replaces**
the in-flight Bob (`electron-ui-migrator`) / Kathy (`post-migration-qa`)
PySide6→vanilla-JS-Electron migration governed by this repo's `CLAUDE.md`. That
migration is superseded, not something later phases need to converge with.

**Open repo-state flag (not resolved, not mine to act on):** this repo currently
contains two full, unrelated stacks for the same product:
- `docai/` — the Python business-logic/UI layer the Bob/Kathy effort was
  migrating off of (`docai/app/*`, `docai/modules/*`, `docai/rpc_server.py`,
  plus compiled `__pycache__/*.pyc`). Recent commits show the PySide6 `ui/`
  layer itself has already been dropped, but the Python modules, RPC server,
  account/config code, etc. are all still present and still being edited on
  this branch (`fix/test-failures-aug11`, per `git status`).
- `electron/` — the vanilla-JS Electron frontend Bob/Kathy were migrating *to*
  (`electron/main/*.js`, `electron/renderer/*.js`, `electron/preload/preload.js`).
  `package.json` at repo root still points `main` at
  `electron/main/main.js` and only depends on a bare `electron@^33` devDependency
  — there is no Forge/Vite/React/TypeScript/Drizzle tooling installed yet.
- No `mazentas/`-style tree, no `src/main`, `src/renderer`, `src/preload`,
  `src/db`, `forge.config.ts` etc. exist anywhere in the repo yet (checked via
  `Glob` on `mazentas/**` and the full tree). **Nothing from SPEC.md's plan has
  been implemented.** The "implemented" column below reflects that.

Per my mandate I do not delete, move, or edit `docai/`, `electron/`, or this
repo's `CLAUDE.md` — only flagging that someone needs to decide (a) whether the
new app is built at this repo's root (superseding `docai/`/`electron/` in
place) or in a fresh repo/subfolder per SPEC.md §4's literal `mazentas/` root,
and (b) when/how `docai/` and `electron/` get archived or removed, and whether
`CLAUDE.md`'s Bob/Kathy orchestration rule should be retired now that its
target effort is superseded. Phase 1 below proceeds on an explicit, flagged
assumption about (a) — see "Cross-phase dependencies".

**Update, Round 2:** `docs/test-plan/TEST_CASES.md` now exists (Gwen, Round 2)
— Phase 1 entries are complete and match the implemented spec files below;
Phases 2–8 are drafted (all 46 EC-01..46 rows present) so Phase 2 onward can
build directly against it instead of re-deriving acceptance criteria from
SPEC.md §9/§11/§12 cold, which is what the "Acceptance criteria" sections
below still do since they predate the catalog.

## Status table

| # | Phase | Planned | Implemented | Last known pass rate (Gwen) |
|---|---|---|---|---|
| 1 | Khung app | Planned (prior run) | **Implemented**, Round 1 crash fixed in Round 2 — `typecheck`/`lint`/`test`/`e2e`/`make` all green; Peter re-confirmed `test` 21/21 and `e2e` 1/1 himself this round, and Gwen's own Round 2 re-run (clean-state `package` rebuild) officially confirms the same | **Round 1 (Gwen): `test` 21/21 (100%); `e2e` 0/1 (0%) — overall 21/22 (95.5%).** Round 2 (Gwen's official re-run): `typecheck`/`lint` green, `test` 21/21, `e2e` 1/1 — **22/22 (100%)**, confirmed from a clean `.vite`/`out` rebuild. Quality gate met (+1/22 vs. Round 1). Phase 2 may proceed. |
| 2 | Tài khoản | Planned (prior run) | **Implemented**, Round 3 — E1 (login/signup/activate/forgot-password 3-step) + E12 Settings, `typecheck`/`lint`/`make` all green; Peter also ran a full `e2e` sanity pass himself this round (10/10, up from an initial self-found 2/10) given the large new surface, though Gwen's official run is still the number of record | **Gwen's official Round 3 run confirms it:** `typecheck`/`lint` green, `test` **43/43 (100%)**, `e2e` **10/10 (100%)**, run twice, no flakiness — **combined 53/53 (100%)**, up from Round 2's 22/22. Quality gate met (strict improvement, not just flat). Phase 3 may proceed. |
| 3 | Chat và đội | Planned (prior run) | **Implemented**, Round 4 — sidebar (Chat/Thư mục/Đội), home screen, chat (team channel + DM, `@`-mention routing, Kho-suggestion fallback), staff profile panel, Kho K1–K3 install flow; `typecheck`/`lint`/`make` all green; Peter also ran `test`/`e2e` himself this round as a sanity check given the large new surface (64/65 unit, 21/21 e2e twice), though Gwen's official run is still the number of record | **Gwen's official Round 4 run confirms it, with one correction and one gap closed:** `typecheck`/`lint` green (3 configs / 0 warnings). Verified Peter's `/kho`-is-now-stale flag by reading `mock-server.ts`/`mock-kho-routes.ts` directly (GET `/kho` really is a real 200 route now, Phase 3's own "Xong khi"), then fixed the one stale assertion in `tests/unit/mock-gateway.spec.ts` (removed `/kho` from the "still-501" list, one line, under Gwen's narrow "correct a genuinely wrong existing test" exception, not a new file) → `npm test` **65/65 (100%)**. Separately found a real catalog-vs-implementation gap: TC-FLOW-013 (Đội S6 glossary tooltip) named `tests/e2e/team-kho.spec.ts` as its spec file, but that file never actually exercises `GlossaryTooltip`/`StaffProfilePanel` — filled with a new sibling file, `tests/e2e/team-glossary-tooltip.spec.ts` (4/4 passing). `npm run e2e`, run twice from a clean rebuild (`rm -rf .vite out && npm run package`, one `@electron/get` `fetch failed` retry on the first attempt, same known flakiness as every prior round; migrations folder confirmed present at `.vite/build/db/migrations/` both times) — **25/25 (100%) both runs, no flakiness** (21 from Peter's Round 4 work + 4 new from Gwen). **Combined `test`+`e2e`: 90/90 (100%).** `npm run make` not re-run by Gwen this round (same out-of-scope reasoning as Rounds 2–3). |
| 4 | Agent | Planned (prior run) | **Implemented, Round 5 (last round of the 5-round cap)** — `AgentRuntime`, `deputy.ts` (Mazen's task-splitting + pre-assignment wallet check), `staff.ts` (per-task tool-use run), `prompts/{mazen,staff}.ts`, `tools.ts` (server-side-enforced tool dispatch), `queue/{TaskQueue,FileLock}`, `gateway/mock-llm-routes.ts` (real `/llm/stream` SSE), `ReviewCard.tsx`; `typecheck`/`lint`/`package`/`make` all green; Peter also ran `test`/`e2e` himself this round as a sanity check given the large new surface (104/104 unit, 29/29 e2e), though Gwen's official run is still the number of record | **Gwen's official Round 5 run confirms it exactly (this is the loop's final number):** `typecheck`/`lint` green (3 configs / 0 warnings). `npm test` **104/104 (100%)**, matching Peter's own sanity number exactly — no correction needed to any existing spec file this round. `npm run e2e`, clean rebuild (`rm -rf .vite out && npm run package`, one `@electron/get fetch failed` retry, same known environmental flakiness every round has hit, succeeded on retry with zero code changes), run **twice** — **29/29 (100%) both runs, no flakiness**. **Combined `test`+`e2e`: 133/133 (100%)**, up from Round 4's 90/90 (100%). Gwen also specifically re-verified (by reading `chat-service.ts`/`chat-service.spec.ts` directly, not just re-running them) Peter's flagged claim that the untouched Phase 3 test still passes for the right reason: every call site in that spec constructs `ChatService` with exactly 3 args, so the optional 4th `agentRuntime?` param is `undefined` and `send()`'s `if (this.agentRuntime && ...)` guard never evaluates true — a structural guarantee, not a timing coincidence. Confirmed correct, no fix needed. |
| 5 | File và trình soạn | **RESTARTED 2026-12-09** (full-integration mandate, CLAUDE.md) — old Round 1/2 minimal-footprint approach below is SUPERSEDED | **In progress, Phase 5 (restarted) Round 1 (Peter)** — real genoffice engines (`docx-engine`/`pptx-engine`/`xlsx-gateway`/`zip-gate`, `pdf2docx` vendored but not yet wired) vendored and wired end to end: `FileService`/`FolderService` now actually constructed + IPC-registered in `index.ts` (found unwired), real `FolderTree`/`EditorScreen` renderer built from zero, 6 real bugs fixed (IPC arg-count typo, missing `ne` import, a `TaskService.approve()` async-contract break reverted back to Phase 4's original sync form, eslint vendor-lint gap, a Windows `spawnSync('npx.cmd',...)` EINVAL bug blocking `npm run make`, a missing vendored-asset copy step blocking Rolldown bundling); `typecheck`/`lint`/`make` all green; new unit test `tests/unit/file-service-genoffice-engines.spec.ts` (5/5, sanity-checked solo) proves real `.docx`/`.xlsx` open+accept round-trips against hand-built valid OOXML fixtures; see `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 1 (Peter)" section for full detail | Pending — Gwen's official run for this restarted round has not happened yet. **Superseded, old-approach numbers below, kept for history only:** **Gwen's official Round 1 run (new cycle, no prior-round baseline — raw number, not a delta):** `typecheck`/`lint` green (3 configs / 0 warnings). `npm test` **165/165 (100%) of runnable tests** (26 files, 1 documented environment-gated skip — a Windows-symlink probe this machine fails without Developer Mode). `npm run e2e`, clean rebuild (`rm -rf .vite out && npm run package`, no `@electron/get` retry needed this round) — first run **61/62**, the one failure being exactly the gap Peter flagged (`tests/e2e/sidebar-modes.spec.ts`'s now-retired `.mz-sidebar-placeholder-title` assertion); confirmed genuinely stale by reading `FolderTree.tsx` directly (the class no longer exists anywhere, replaced by a real `.mz-ft-empty-title` empty state), so fixed under Gwen's own narrow "correcting a genuinely wrong/stale test" exception (one assertion, one existing file, documented inline) — re-ran the full suite twice more: **62/62 (100%) both times, no flakiness. Combined `test`+`e2e`: 227/227 (100%)** of runnable tests. Independently verified (by reading the code, not trusting the claim) that `task-service.ts`'s new optional `fileService` param leaves all 4 existing Phase-4 test call sites unaffected — confirmed each constructs `TaskService` with exactly one argument, so the new branch is structurally unreached by any Phase 1–4 test. Confirmed the 4 new test files (`office-zip-gate`, `file-service`, `folder-service` unit specs + `folder-tree-and-editor` e2e) genuinely exercise real failure/edge conditions (forged zip-size rejection, path-traversal/symlink-escape, real hash/mtime external-mod detection, real EC-19 duplicate-name collisions, undo/dependent-task detection), not happy-path smoke tests. Confirmed gap #2 is real: `docs/test-plan/TEST_CASES.md` names `tests/e2e/ec-19-rename-conflict.spec.ts`/`ec-20-folder-missing.spec.ts`/`ec-43-approved-then-wrong.spec.ts`/`ec-44-undo-dependent-task.spec.ts`/`ec-45-version-history.spec.ts`/`folder-tree.spec.ts`, none of which exist under those names; EC-20/43/44 have **zero** e2e-level coverage (only unit-level proof of the underlying service logic), EC-45 only the empty-history case — flagged for Round 2, not filled this round per the round's own instruction. Full detail, including the handoff language for Kathy's first Phase 5 score against the new 80/100 gate, in `docs/TEST_RESULTS.md`'s "Phase 5 — Round 1 (Gwen) — official test run" section. **Round 2 (Gwen's official run, against Peter's Round 2 fix-first work — the Editor's docked chat column + FolderTree's right-click context menu/delete):** `typecheck`/`lint` green. `npm test` **173/173 (100%) of runnable** (174 incl. the same documented skip), up 8 from Round 1. `npm run e2e`, clean rebuild, run twice — **74/74 (100%) both runs, no flakiness**, up 12 from Round 1 (62→74). **Combined `test`+`e2e`: 247/247 (100%)**, up from Round 1's 227/227 — flat at the 100%-of-runnable ceiling but a strict +20 improvement in absolute passing-test count, zero regressions; quality gate met on the same "flat-at-ceiling acceptable if strictly more tests pass" basis this project has used since Phase 1–4's Round 4. Fixed `folder-tree-and-editor.spec.ts`'s flagged 2nd test (double-click rename/root "+"/old EC-19 copy, all genuinely retired by Round 2's real code, verified independently) under Gwen's own narrow stale-test exception — one test, documented inline, same pattern as Round 1's `sidebar-modes.spec.ts` fix. Added a new file, `tests/e2e/editor-chat-column-dm.spec.ts`, to close a real coverage gap Peter's own `editor-chat-column.spec.ts` left open: the chat column's claimed "pending task → assignee DM" and "approved version → assignee DM" derivation branches were previously unproven by any test (only the team-channel fallback was exercised) — both now independently confirmed correct against real DB state. Full detail, including Kathy's Round 2 handoff language (flagging the Editor chat column and FolderTree context menu as the two big re-scoreable items), in `docs/TEST_RESULTS.md`'s "Phase 5 — Round 2 (Gwen) — official test run" section. **[Everything above this point in this cell describes the discarded Round 1/2 minimal-footprint approach — superseded, kept for history only.] Restarted-cycle numbers (current):** Round 1 (Gwen, official): **210/210 (100%)** combined test+e2e, typecheck/lint clean — one pre-existing stale e2e assertion fixed under her own narrow exception (`sidebar-modes.spec.ts`, 3rd time this exact line has needed it). Round 1 (Kathy): **78.59/100** against the cycle's 80/100 gate (ceiling 83.39/100) — NOT MET by 1.41 points. Round 2 (Peter, fidelity-gap-closing, not fix-first): fixed `.mz-ed-del`'s color-token regression; reconciled the Editors accept/reject UI shape (floating per-change-set review cards + chat bulk-action bar, replacing the persistent side-panel list); built design frame `#f10-4`'s "Tạo file mới" kind-picker dialog with real blank `.docx`/`.xlsx` generation; fixed EC-19's dropped noun. `typecheck`/`lint`/`make` all green (re-confirmed via a full clean rebuild); 2 new unit test files (7 tests) passing solo. **Known, disclosed break for Gwen's Round 2 run:** `tests/e2e/folder-tree-editor.spec.ts`'s EC-19 test drives the now-replaced inline file-creation box — expected to fail, flagged for her own narrow stale-test exception. **Round 2 (Gwen, official — done):** confirmed and fixed the disclosed EC-19 break under her own narrow exception, but found a second, undisclosed, genuine regression she did NOT fix (per her own hard rule against papering over real failures): `EditorScreen.tsx`'s new pending-cards block renders nothing at all for the zero-pending case, breaking Round 1's own `folder-tree-editor.spec.ts` empty-state assertion. `test` **154/154 (100%)**; `e2e` clean rebuild ×2, identical both times, **69/70**. **Combined 223/224 (99.55%) — a real regression vs. Round 1's 210/210 (100%), quality gate NOT met.** Also independently verified the task/staff LEFT JOIN's no-assignee null-handling and the `.pptx` fallback's safety (both through real new UI tests, not just reading code), and flagged a second, non-test-breaking integration gap: chat-created files' logical `"Documents/<name>"` paths never surface in the real on-disk `FolderTree`, so the new PendingChangeCard/bulk-bar UI has no real production path to ever being populated yet. Added `tests/e2e/editor-pending-change-card.spec.ts` (3) + `tests/e2e/folder-tree-newfile-dialog.spec.ts` (4), all passing. **Hands back to Peter for a fix-first round** (the empty-state regression), not to Kathy yet. **Round 3 (Peter, fix-first — done):** item 1 (empty-state regression) resolved by re-checking the design artifact's own `Word/01–04.png` frames fresh — they confirm nothing should render in the zero-pending case, so `EditorScreen.tsx` needed no code change, only removal of the two now-dead `vi.json` keys; told Gwen the empty-state copy does not come back, hers to retarget under her own exception. Item 2 (the `create_file` real-path gap) fixed, not deferred: `tools.ts`/`staff.ts`/`agent-runtime.ts`/`index.ts` now thread `settings.defaultFolder` through so a chat-created file writes real bytes under the boss's real chosen folder and is genuinely discoverable by `FolderService.scanDir()`, with every new param optional/trailing so the pre-existing `agent-runtime.spec.ts` is untouched. New file `tests/unit/agent-runtime-create-file-real-path.spec.ts` (3 tests) proves it through the real plumbing; 17/17 passing with the 3 files it must not regress. **Mid-round, a third, higher-priority item was added by the coordinator (user-reported): the real packaged app opened and showed nothing at all.** Root-caused and fixed in `forge.config.ts` (`better-sqlite3` was silently excluded from the packaged app by `@electron-forge/plugin-vite`'s auto-ignore, causing a `MODULE_NOT_FOUND` that killed `createWindow()` before it ever ran) via a custom `ignore` function plus `asar.unpack`/`prune: false`/`rebuildConfig.ignoreModules`, each setting found and corrected across real rebuild-and-reinspect iterations, not assumed correct on paper. **Independently re-verified past "`make` exits 0"**: re-listed the final asar (194 entries, exactly `.vite/**` + `better-sqlite3`, no stray dependency stubs) and actually launched the real packaged exe, confirming via `tasklist` that 4 processes (main/renderer/GPU/+1) stayed alive and the captured log showed the renderer genuinely render real UI with zero errors. `typecheck`/`lint`/`make` all green. Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 3 (Peter) — fix-first" section (Item 0 for the packaging fix, Items 1–2 for the original two). Hands off to Gwen for her official Round 3 run next. **Round 3 (Gwen, official — done):** independently re-verified all three items (item 0's packaged-exe fix, item 1's design-evidence resolution, item 2's `create_file` real-path fix) by reading the code directly, not trusting Peter's summary. `typecheck`/`lint` green. `npm test` **157/157 (100%)**. `npm run e2e`, clean rebuild, run twice — **70/70 (100%) both runs, no flakiness**. **Combined `test`+`e2e`: 227/227 (100%)** — regression fully resolved vs. Round 2's 223/224 (99.55%), and +17 over Round 1's 210/210. Quality gate met. Hands off to Peter, then to Kathy for her Round 2 rescore (gate 80/100, ceiling 83.39/100). **Round 4 (Peter) — triggered by a direct, confirmed user complaint ("the Word interface is still completely missing the editing features that genoffice has"):** built the real direct-editing surface Round 1–3 never had — genuine `contentEditable` typing + real Bold/Italic/Underline ribbon commands on `.mz-ed-doc`, saved through a new `FileService.saveDirectEdit()`/`file.save` IPC path into real `saveDocx` bytes (not a CSS-only illusion). New `FormattedRun`/`FileOpenResult.editableParagraphs` (kept off `FileContent` itself so two pre-existing tests' exact-equality `.content` assertions stay untouched); `docxEditableSlots()`/`buildDirectEditSaveBlocks()` add a table/image data-loss guard the pre-existing AI change-set path doesn't have (throws rather than guessing when a table/image coexists with a paragraph-count change). Explicitly deferred this round: track changes for the boss's own direct edits, tables/images/mail-merge/content-controls/charts/headers-footers, styles beyond bold/italic/underline, Excel/PowerPoint direct editing, and editing concurrently with a pending AI proposal. `typecheck`/`lint`/`package`/`make` all green; new file `tests/unit/file-service-direct-edit.spec.ts` (5/5, plus the full 162/162 suite together, no regressions); **real end-to-end manual verification through the actual packaged dev build** (typed real text + toggled real Bold via Playwright-driven real keyboard/mouse events, saved via Ctrl+S, closed, independently re-read the real `.docx` bytes on disk, then relaunched the app fresh and confirmed the reopened editable surface renders the persisted bold text) — full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 4 (Peter)" section. Hands off to Gwen for her official Round 4 run next. **Round 4 (Gwen, official):** `typecheck`/`lint` green, `test` 162/162, `e2e` 71/71 both runs — combined 233/233 (100%), up from Round 3's 227/227, gate met, no regressions. **Round 2 (Kathy) rescore:** 79.74/100 against the cycle's 80/100 gate (ceiling 83.39/100) — NOT MET by 0.26 points; highest-leverage items named: the bulk-action bar's placement (standalone footer vs. inline per-message chat annotation) and the design's own secondary "format group" toolbar being mostly unbuilt. **Round 5 (Peter) — addressing Kathy's Round 2 priority list items 1-3:** found Kathy's priority items 1-3 already substantially coded in `EditorScreen.tsx`/`ChatScreen.tsx`/`file-service.ts`/`types.ts` from an interrupted prior pass (own "Round 5" doc comments already present) but left in a broken, never-verified state — 5 `tsc` errors (an undefined `AlignIcon` component, 2 `string|undefined` narrowing errors) and `editor.css` never updated for the new toolbar/bulk-bar classes. Fixed the TS errors, added `AlignIcon` (24x24 stroke-icon, same convention as `AttachButton`/`SendButton`), and wrote the missing CSS for `.mz-ed-toolbar-group-btn`/`-select`/`-style-btn`/`-sep`/`.mz-ed-bulk-check`, restyling `.mz-ed-bulk-bar` from a bordered footer strip to a plain inline-text annotation (no border/background) matching the design's own plain-text rendering now that it renders inside the proposing chat message's own bubble (`ChatScreen.tsx`'s pre-existing `bulkBarMessageId` match logic, confirmed working). `typecheck`/`lint`/`package` all green; targeted `vitest run` (13/13) + all 3 pre-existing, untouched editor-related e2e spec files (8/8) pass unmodified. Live-verified with a disposable, scratch-only Playwright spec (deleted after use, per the hard rule): the bulk bar genuinely renders nested inside the review-card message's own `.mz-cm-bd` (not a sibling footer), and the secondary toolbar (Đội/Dán group buttons, font-family/size selects, bullet, 3 alignment buttons, 2 AaBb style presets, Theo dõi sửa/Ghi chú) renders in full during a pending-review state, not just direct-edit mode — screenshots confirmed visually. Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 5 (Peter)" section. Hands off to Gwen for her official Round 5 run next. **Round 5 (Gwen, official):** `typecheck`/`lint` green, `test` 162/162 (unchanged), `e2e` 71/71 both runs (unchanged) — combined 233/233 (100%), flat vs. Round 4's 233/233, gate met under the "flat-at-ceiling acceptable" exception since the suite was already at 100% and stayed there with zero regressions. One real environmental obstacle hit and resolved: the `C:` system drive's temp staging space for Electron Forge/Packager was nearly full (~175MB free), failing the first clean-rebuild `npm run package` attempt; deleted 181.4MB of stale debris that same failed attempt had left in `C:\Users\Admin\AppData\Local\Temp\electron-packager`, after which the next attempt succeeded clean. No stale test found, no new spec file added — this round's UI changes are already covered at the class-name/text-content level by the pre-existing bulk-bar and direct-edit-save specs. Flagged one coverage note for the next round: the new secondary-toolbar controls (font/size selects, style presets, alignment buttons, group-button placeholders) have no dedicated e2e assertions yet. Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 5 (Gwen) — official test run" section. Hands off to Kathy for her Round 3 rescore (gate 80/100, ceiling 83.39/100). **Round 3 (Kathy) rescore — done:** independently re-verified live (a disposable, seeded-`review_card`+`change_set` Playwright scenario the existing suite never constructs, deleted after use) that both of Round 2's top-named gaps are genuinely closed — the bulk bar nests inside the proposing message's own chat bubble, and the secondary toolbar (4 group buttons, 2 font/size selects, 2 style presets, 3 alignment buttons) renders in full, correctly disabled, during a pending-review state. Confirmed via a file-mtime sweep that only `EditorScreen.tsx`/`editor.css` changed since Round 2, so every other screen holds flat. **Score: 80.14/100 — gate (80/100) MET, by 0.14 points** (item 15 Editors 5.65→6.05, +0.40). Flagged this as a thin, marginal pass (the item-15 partial-credit judgment call plausibly ranges 79.99–80.29) and named a 7-item optional priority list for further polish (inert non-Home ribbon tabs, 2 newly-found minor layout nits, plus the already-known `pdf2docx`/`.pptx`-write/undo-pre-confirmation-UX gaps) — none required by the gate itself. Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 3 (Kathy) — rescore" section. This is Round 3 of the Kathy sub-loop's own 5-round cap; 2 rounds remain if the coordinator/user want more polish, but none are required since the gate is now met. **Round 6 (Peter) — not gate-driven (gate already met at 80.14/100); the user chose to keep going specifically to close `pdf2docx` wiring and `.pptx`'s real write path, both carried forward undone since Round 1 of this cycle.** `pdf2docx`: installed two real, previously-missing npm dependencies (`@embedpdf/pdfium@2.15.1`, `bidi-js@1.1.0` — the latter had silently never been installed since Round 1, masked only by its own ambient `.d.ts` type shadow) plus a dev-only `@types/emscripten@1.41.6`; new `src/main/services/pdf-engine.ts` lazily initializes the real PDFium WASM module and feeds it to `convertPdfToDocx`, whose output is piped into the *same* `docx-engine` paragraph reader `word` already uses; new `FileContent` kind `'pdf'` (deliberately not merged into `'paragraphs'`, since that kind also gates `EditorScreen`'s direct-edit/save surface a `.pdf` must never get). Found and fixed a real wasm-level bug via a disposable debug test: `init({ wasmBinary })` alone wasn't enough — PDFium's own `_PDFiumExt_Init()` export also had to be called, or every conversion crashed with a raw "memory access out of bounds" inside `_FPDF_LoadPage` (reproduced against both a hand-built and a real downloaded PDF before the fix, confirmed resolved after). `.pptx` write path: new `ChangeOp` variant `setSlideText` (slide-level granularity, matching what `.pptx`'s own read model already shows); new `FileService.applySlideTextEdit()` mutates the first top-level text-bearing element in place (or inserts a new text box via `pptx-engine`'s own `addElement` if the slide has none) and sets it `dirty`, then `acceptChangeSet()`'s new `ppt` branch calls the real `savePptx()` — no longer bookkeeping-only. Both wired at the exact same integration depth the pre-existing `.docx`/`.xlsx` write paths already were (confirmed via `Grep`: no production agent-tool call site invokes `proposeChange` for *any* file kind yet, a pre-existing gap neither closed nor worsened this round). `@embedpdf/pdfium` kept `external` in `vite.main.config.ts` (its real ESM build evaluates a top-level `import.meta.url` this app never needs) and added to `forge.config.ts`'s packaging `KEEP` allowlist alongside `better-sqlite3`, same pattern, no `asar.unpack` needed (plain data file, not a native addon). `typecheck`/`lint` clean; full clean-rebuild `npm run package` succeeded, re-listed asar (216 entries, +22 exactly matching `@embedpdf/pdfium`'s own files including `pdfium.wasm`), actually launched the packaged exe (4 processes stable, zero `MODULE_NOT_FOUND`), then killed it. 2 new unit test files (`file-service-pdf-read.spec.ts` 2/2, `file-service-pptx-write.spec.ts` 4/4) plus a disposable, deleted-after-use live e2e spec proving a real `.pdf` renders its real converted text through the actual running app, not the old "chưa xem trước được" fallback. Full suite **168/168 (100%)**, up from Round 5's 162/162, zero regressions. No UI/design-governed surface touched this round (no Kathy rescore expected to move). Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 6 (Peter)" section. Hands off to Gwen for her official Round 6 run. **Round 6 (Gwen, official):** `typecheck`/`lint` green. `npm test` **168/168 (100%)**, `npm run e2e` **71/71 (100%) both runs** — **combined 239/239 (100%)**, up from Round 5's 233/233, +6 net-new (Peter's 2 pdf-read + 4 pptx-write unit tests), zero regressions, gate met by the stronger strictly-higher measure. Independently re-verified both new integration points live through the real UI with her own disposable fixtures (different text strings than Peter's own, deleted after use): the PDF read path renders real `pdf2docx`-converted text with zero `.mz-ed-unsupported` matches; the `.pptx` write path's **Duyệt** click was independently confirmed at the raw on-disk XML level via plain `JSZip` (not `pptx-engine`'s own reader), proving the new bytes are genuinely written, not just reported as such. Re-listed the packaged asar (216 entries, +22 all `@embedpdf/pdfium`) and actually launched the packaged exe (4 processes stable, zero `MODULE_NOT_FOUND`). No stale test found, no new permanent spec file added (her own verification used disposable files by design). Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 6 (Gwen) — official test run" section. Hands off to Kathy for a fresh rescore. **Round 4 (Kathy) rescore — done:** per the coordinator's explicit brief, did not just accept Peter/Gwen's "no UI change expected" prediction — independently re-verified live with a disposable, deleted-after-use Playwright spec seeding a real `.pdf` alongside a real `.docx` in the same seeded folder. Confirmed the new `content.kind === 'pdf'` render branch in `EditorScreen.tsx` is a byte-for-byte reuse of the exact same `.mz-ed-doc`/`paragraphBlocks` treatment `word` already uses (identical DOM shape, same tile-accent-color convention correctly switched to `--accent-pdf`/red per the pre-existing token), and that the formatting toolbar is correctly `disabled`/non-`contentEditable` for the read-only `.pdf` surface (`isEditableSurface` gates on `content.kind === 'paragraphs'`, which `'pdf'` deliberately never matches) while remaining fully live for `.docx` in the same session — screenshotted both side by side. Re-ran the file-mtime sweep since Round 3: confirmed only `EditorScreen.tsx`/`editor.css`/`src/shared/types.ts`/`src/main/services/{file-service.ts,pdf-engine.ts}` changed, `editor.css`'s own touch traced to a pre-existing, unchanged `.mz-ed-tile[data-doctype='pdf']` rule (not new this round) and `setSlideText` confirmed to have zero renderer-facing references (`Grep`, no hits in `src/renderer`) — a pure main-process/shared-type change with no new UI surface. Also noted, as a disclosed-but-not-penalized observation (consistent with Rounds 1–3's own established scoping, not a new deduction): the design corpus's older `DocAI MVP - PowerPoint & PDF.dc.html`/`exports/PowerPoint_PDF/*.png` shows a materially richer, dedicated PDF-viewer mockup (page thumbnails, highlight/annotate, in-document search, PDF→Office conversion) that the single unified `/editor/:fileId` shell doesn't replicate — read as an earlier, pre-"Mazentas" per-document-type iteration superseded by the single consolidated `Mazentas UI v4 - Editors.dc.html` shell SPEC.md §6's own row already specifies (one route for Word/Excel/PowerPoint/PDF alike), consistent with every prior Kathy round already scoring item 15 only against `Mazentas UI v4 - Editors.dc.html`'s own Word/Excel frames — flagged for the coordinator to confirm scope explicitly, not silently resolved. **Score: 80.14/100, flat vs. Round 3 — gate (80/100) still MET.** Every one of the 16 screens holds at its exact Round 3 value; item 15 (Editors) specifically re-verified live and confirmed unchanged at 6.05/6.25, the pdf branch introducing no new divergence to score. Full detail, including the per-screen table, in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 4 (Kathy) — rescore" section. **Recommendation: conclude this Phase 5 cycle and move to Phase 6** — the gate has now been confirmed met across two consecutive rescores (Round 3: 80.14, Round 4: 80.14, same number via independent live re-verification both times), the two items that motivated continuing past the gate (`pdf2docx`, `.pptx` write path) are now genuinely closed, and no regression or new divergence was found this round; 2 rounds remain in this sub-loop's own 5-round cap if the user wants further polish (the 7-item priority list from Round 3 is still open, unchanged), but none are required by the gate. |
| 6 | Ví và lương | Not planned | Not implemented | — |
| 7 | Tình huống biên còn lại | Not planned | Not implemented | — |
| 8 | Phát hành | Not planned | Not implemented | — |


## Round-by-round execution log

The full round-by-round history has moved to `docs/TEST_RESULTS.md` (split
out 2026-12-08 to keep this file focused on scope/architecture/plan): the
original Peter↔Gwen implementation loop's "Loop log" table, and every round
of the gated Peter → Gwen → Kathy UI-fidelity cycle (Peter's changes, Gwen's
official test numbers, Kathy's fidelity scores). **Append new rounds there,
not here** — this file's own "Loop log"/"Gated Peter → Gwen → Kathy cycle"
sections no longer exist here; a round in progress when this split happened
should finish its append against `docs/TEST_RESULTS.md` instead, as a new
section there (don't recreate the old sections in this file).

---


## Packaging bug found outside the gated cycle (flagged 2026-12-08, by the user) — FIXED 2026-12-10, Phase 5 (restarted) Round 3

**Status: resolved.** This is the exact bug carried forward below for
"Peter, scoped as its own fix-first round" — picked up as Item 0 of Phase 5
(restarted)'s Round 3, after the user independently reproduced it again
against the then-current packaged build and it was relayed mid-round as the
round's top-priority fix. Fixed in `forge.config.ts` via a custom
`packagerConfig.ignore` (admitting `node_modules/better-sqlite3/**`
alongside `.vite/**`), `asar.unpack: '**/*.node'`, `prune: false`, and
`rebuildConfig.ignoreModules: ['better-sqlite3']` — not just "`npm run make`
exits 0" this time: independently re-verified by re-listing the final
`app.asar` (194 entries, exactly the two intended paths, no stray
dependency stubs) and **actually launching the real packaged exe**
(`out/Mazentas AI Workspace-win32-x64/mazentas-ai-workspace.exe`), confirming
via `tasklist` that 4 processes (main/renderer/GPU/+1) stayed alive past 13
seconds with the renderer's own captured log showing it genuinely load
`index.html` from inside the asar and render real UI content, zero errors.
Full root-cause/fix/verification detail in `docs/TEST_RESULTS.md`'s "Phase 5
(restarted) — Round 3 (Peter) — fix-first" section's "Item 0." The original
write-up below is kept verbatim for history, not deleted, since it's the
first, independent discovery of the same root cause.

**Gwen's independent re-verification (2026-12-10, same round):** confirmed
all of the above herself rather than trusting Peter's account — re-listed
the asar after her own clean rebuild (194 entries, same two intended
paths, no stray stubs, `db/migrations` present), confirmed all 8
platform/arch `.node` prebuilds present under `app.asar.unpacked` on disk,
and independently launched the real packaged exe (after confirming zero
`mazentas-ai-workspace.exe` processes were running beforehand), finding 4
live processes stable at both +8s and +13s with zero `MODULE_NOT_FOUND`/
unhandled-exception lines in the captured log — then killed all 4 test
processes and confirmed via `tasklist` that none were left running. Full
detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 3 (Gwen) —
official test run" section.

Not part of the Kathy UI-fidelity gate above and not scored by it — a real
functional bug the user found by trying to run the actually-packaged app
themselves, which none of Peter/Gwen/Kathy's "`npm run make`/`npm run
package` green" checks ever caught across any round.

**The bug:** launching the packaged exe at
`out/Mazentas AI Workspace-win32-x64/mazentas-ai-workspace.exe` throws
`Error: Cannot find module 'better-sqlite3'` in the main process at startup
(before any window opens). Inspecting the built `app.asar` directly
(`npx @electron/asar list`) confirms it contains **only** `.vite/**` (114
entries total) — no `node_modules`, no `package.json` at all. Every npm
dependency (`better-sqlite3`, `react`, `zod`, `zustand`, etc.) is entirely
absent from the packaged app, not just the native `.node` binary.

**Root cause:** `@electron-forge/plugin-vite`'s default packaging behavior
only carries the `.vite` build output into the packaged app, on the
assumption that Vite has bundled everything the app needs. That's true for
pure-JS dependencies (Vite inlines them into `main.cjs`/`preload.cjs`), but
`better-sqlite3` is a native module (a compiled `.node` binary) that Vite
cannot bundle — it has to be left as an external `require()` and the actual
module files copied into the packaged app separately. `forge.config.ts`'s
`packagerConfig` has no `asarUnpack`/`extraResource` entry (or equivalent)
to make that happen, so the dependency is silently dropped from every
`npm run package`/`npm run make` build.

**Why no round caught this:** every e2e run (Gwen's official numbers every
round, Kathy's own screenshot method every rescore) launches
`.vite/build/main.cjs` **directly from the repo** via
`tests/e2e/helpers/launch-app.ts`'s `electron.launch({ args: [...] })` —
Node's module resolution then walks up from that path and finds the repo's
real `node_modules` on disk, so `require('better-sqlite3')` always succeeded
in every test context. Nobody's test ever launched the actual
`out/**/resources/app.asar`-packaged exe the way a real user would — so
`npm run package`/`npm run make` reporting "green" every round only ever
meant "the packaging command exited 0," never "the packaged app actually
starts." Phase 1's own "Xong khi: App mở được" criterion has therefore not
actually been true for the packaged build this whole time, despite being
marked met in this file's Phase 1 status-table row.

**User's decision (2026-12-08):** not fixing this immediately — the gated
Kathy cycle continues first. The user was given a quick manual workaround in
the meantime (`.\node_modules\.bin\electron.cmd .vite\build\main.cjs` run
from the repo root, which sidesteps the asar packaging issue by using the
repo's real `node_modules` the same way the e2e tests do) rather than the
broken packaged exe.

**Carried forward, needs a real fix eventually (next natural owner: Peter,
scoped as its own fix-first round, not folded silently into a Kathy-cycle
round since it's a correctness bug, not a design-fidelity gap):** add
`asarUnpack` (or an equivalent packaging step) to `forge.config.ts` for
`better-sqlite3` (and check whether any other native/binary-dependent
package needs the same treatment), then actually launch the packaged exe
from `out/` — not just `.vite/build/main.cjs` — to confirm the fix for real
before calling `npm run make` green again.

---

## Phase 5 — pre-planning note (external source, read before Phase 5 starts)

Scope guidance the user gave directly on 2026-12-08, for whenever Phase 5 ("File
và trình soạn") actually starts, recorded now so it isn't lost between now and
then.

**When Phase 5 starts, and under what round shape (updated 2026-12-08):** Phase
5 does not start while the Kathy gated cycle above (fixing Phases 1–4's UI
fidelity against Kathy's findings) is still open. Once that cycle concludes
(score ≥90/100, or its own 5-round cap is hit and reported to the user), Phase 5
is the next new-phase work, and per `CLAUDE.md`'s "Kathy — UI design-fidelity
gate" section, it runs as **Peter → Gwen → Kathy**, not a plain Peter↔Gwen round
— Kathy scores the whole app's fidelity, including Phase 5's new editor screens,
on every round, same 90/100 gate, same 5-round cap for that phase's own cycle.

**Mandatory source for the Word/Excel/PowerPoint editor build:**
`https://github.com/genspark-ai/genoffice.git`. Whoever picks up Phase 5 (Peter,
per the active loop) must, in order:

1. Clone/download the repo to a scratch location outside this repo — never
   directly into this working tree.
2. Strip its `.git` history completely (delete the `.git` folder) before
   anything from it touches this repo. It comes in as plain files only, never
   as a git submodule, a subtree that preserves its history, or any other form
   that would pull its commit history into this repo's.
3. Read the actual contents before integrating anything — confirm what it
   really contains (which editor(s) it covers, its license, its tech stack,
   whether it's React/TS-compatible or needs adapting) rather than assuming it
   fits `docs/SPEC.md`'s stack sight unseen. This session could not reach the
   network to inspect the repo itself, so none of that has been vetted yet —
   it's Phase 5's own first step, not already done.
4. Integrate/adapt it into `src/renderer/screens/editors/` (plus whatever
   `src/main`/`src/shared` support it needs), following the same
   reuse-before-rewrite principle `CLAUDE.md`'s Peter↔Gwen section already
   states for `docai/`/`electron/`: port what fits, and where it conflicts
   with `docs/SPEC.md` §6/§12 (ribbon tiếng Việt, track changes, lưu & lịch
   sử) or the design artifact, the spec/design win outright. State explicitly,
   in Phase 5's own planning/loop-log entry, what was reused vs. deliberately
   not and why — same reporting bar every phase above already meets.
5. Confirm the repo's license actually permits this use before shipping any
   of its code in a release build — not yet confirmed by anyone as of this
   note.

## Phase 1 — Khung app

### 1. Scope recap

From SPEC.md §12 row 1, verbatim fields:

- **Việc chính:** "Forge + Vite + React + TypeScript, cửa sổ bảo mật (mục 10),
  tokens.css, vi.json, SQLite + migration, Gateway giả"
- **Xong khi:** "App mở được, CI chạy đủ 5 lệnh"

Concretely this means, and only this means — no screen in §6's table is owned
by Phase 1 (the first owned screen, E1 auth, belongs to Phase 2):

1. An Electron Forge project scaffold using the Vite plugin, TypeScript strict
   throughout, with exact-pinned latest-patch versions per §2's table
   (Electron 45.6.1 specifically, not a `^` range).
2. A `BrowserWindow` created with every flag SPEC.md §10 lists, plus the listed
   Electron fuses, plus a strict CSP.
3. `styles/tokens.css` carrying the design's color/font/spacing tokens (§2's
   convention table + what the artifact's CSS actually encodes — see §5 below).
4. `locales/vi.json` existing and wired through a loader, even though almost no
   screen text exists yet to put in it.
5. SQLite opened via better-sqlite3, schema defined in Drizzle, and at least
   one migration that runs on startup (with a pre-migration backup per §11).
6. A mock Gateway (`src/main/gateway/mock-server.ts`) that starts, stops, and
   answers at least a health check — full endpoint behavior is later phases'
   job (see "Cross-phase dependencies").
7. All five §11 commands runnable and green: `typecheck`, `lint`, `test`,
   `e2e`, `make` — even where, at this phase, some of them are only exercising
   scaffold-level behavior (e.g. `e2e` only proves the window opens; `make`
   only proves Forge can produce an unsigned Windows installer).

### 1b. Reuse from `docai/` and `electron/` (updated brief — not a from-scratch rewrite)

The coordinator refined the architecture-fork resolution mid-run: Phase 1 does
**not** discard the existing Bob/Kathy trees wholesale. I read the relevant
existing files before writing the module breakdown below. **No file under
`docai/` or `electron/` was deleted, moved, or edited by this run** — the
findings below are read-only; porting the reusable pieces into `src/` is
Phase-1 implementation work, not something I did myself.

**(a) Found reusable, ported/planned into Phase 1 (see the module table's
"Source" column below for exactly where from):**
- `electron/renderer/css/tokens.css` — already hand-matched to this same
  design artifact (I independently read the design's raw CSS in §5 below and
  it's the same numbers): `--brand-grad`/`#4F46E5,#7C3AED,#C026D3`,
  `--text-900:#0F172A`, `--bg-app:#EEF0F5` + the two radial glows, shadow and
  radius scale. This is the strongest, most direct port candidate in the
  whole existing tree — `src/renderer/styles/tokens.css` should start from
  this file's values almost unchanged (just renamed to whatever variable
  convention the new renderer code uses), not re-derived from the artifact
  from scratch.
- `electron/renderer/js/strings.js`'s `App.APP_NAME: 'Mazentas AI Workspace'`
  — exact string Phase 1's `vi.json` needs for `app.name`. Ported as-is.
- `electron/main/constants.js`'s `WINDOW_WIDTH/HEIGHT/MIN_WIDTH/MIN_HEIGHT`
  (1360×860, min 1000×640) and `WINDOW_BACKGROUND_COLOR: '#EEF0F5'` — no
  spec/design conflict (SPEC.md states no window size), reusable as the
  Phase-1 `BrowserWindow` defaults.
- `electron/main/main.js`'s overall lifecycle shape (`createWindow()` on
  `app.whenReady`, `activate`/`window-all-closed`/`before-quit` handlers) —
  reusable as the skeleton for `src/main/index.ts`, with its `webPreferences`
  extended (it currently has `contextIsolation`/`nodeIntegration`/
  `webSecurity` but not `sandbox: true` or a CSP — see conflict below) and its
  `loadFile(splash.html)` replaced with the Vite-built renderer entry.
- `electron/main/logger.js` — the scoped-logger-per-module pattern
  (`getLogger(name)`), file location under `%APPDATA%/<dir>/logs/`, and the
  sensitive-key-masking idea are a reusable starting point for a Phase-1
  `src/main/logger.ts`, even though no file in SPEC.md §4's tree names a
  logger module explicitly. See conflict note below on why it needs
  tightening, not just porting as-is.
- `electron/shared/ipc-channels.js` / `electron/preload/preload.js` — the
  *problem* they solve (keep channel names in sync between main and preload)
  is exactly what `src/shared/ipc-channels.ts` is for; the specific channels
  defined there (`native.openFile`, `rpc`, etc.) don't carry over since
  Phase 1 has no file-picker or RPC-multiplexer work yet, but the pattern of
  "one shared source of channel-name truth" is the same one Phase 1 is
  building, just TypeScript-typed and Vite-bundled instead of hand-duplicated
  (see conflict note on why the duplication workaround itself doesn't carry
  over).
- `docai/account/config.py`'s `%APPDATA%/<dir>/config.json` convention
  (migrate-old-path-if-present, write via `mkdir(parents=True)` first) is a
  reusable *shape* for how `src/main/db/client.ts` should handle its own
  one-time "old install, new DB location" migration later — not applicable
  yet since there is no pre-existing DB to migrate from, but the pattern is
  worth keeping for Phase 8's "migration chạy khi khởi động, sao lưu file DB
  trước" requirement.

**(b) Found, but conflicts with SPEC.md/design — NOT reused, conflict stated:**
- **`%APPDATA%` folder name.** `electron/main/constants.js`'s
  `STAGING_DIR_NAME = 'MazentasAIWorkspace'` (also hardcoded in
  `docai/app/constants.py`) is the folder every existing log/config file sits
  under. SPEC.md §5 is explicit and literal: `%APPDATA%/Mazentas/mazentas.db`
  — a different, shorter folder name (`Mazentas`, not `MazentasAIWorkspace`).
  Per the updated brief, SPEC.md wins: `src/main/db/client.ts` opens the DB at
  `%APPDATA%/Mazentas/mazentas.db`, not under the existing
  `MazentasAIWorkspace` folder. (Whether logs/config in a *later* phase also
  move to the `Mazentas` folder for consistency, or deliberately stay under
  the old name for continuity, isn't a Phase 1 question — SPEC.md only
  dictates the DB's path — but it's worth the user deciding explicitly rather
  than two parallel `%APPDATA%` folders accumulating by accident.)
- **Window security flags are incomplete.** `electron/main/main.js`'s
  `webPreferences` has `contextIsolation: true, nodeIntegration: false,
  webSecurity: true` but is missing `sandbox: true` and has no CSP at all —
  SPEC.md §10 requires all four plus a strict CSP and the four Electron
  fuses. Not a product-shape conflict, just incomplete versus the spec's bar;
  `window-config.ts` adds what's missing rather than reusing the object
  as-is.
- **No existing Node/SQLite/Drizzle code exists anywhere in the repo**
  (confirmed by grep across `docai/` and `electron/`) — the old app persists
  everything via `config.json` (`docai/account/config.py`), never SQLite.
  There is nothing to port for `src/db/schema.ts` or the migration; §5's
  15-table schema is new work, not an adaptation.
- **Logger scope is broader than §10 allows, if reused verbatim.**
  `electron/main/logger.js` masks a fixed set of secret-shaped *keys*
  (`password`, `token`, etc.) inside `meta`, but otherwise logs whatever
  `message`/`meta` a caller passes — including, in the old app, user-facing
  strings. SPEC.md §10 is stricter: "Không ghi nội dung file hay tin chat vào
  log. Log chỉ ghi mã sự kiện và id" (log only event codes and ids, never file
  or chat content, full stop — not just named-secret fields). The existing
  logger's *shape* (scoped logger, file split by severity, `%APPDATA%` based
  path) is still reusable; its masking behavior is not sufficient on its own
  and must not be trusted to make arbitrary `message`/`meta` safe to log —
  callers still have to only ever pass event codes/ids, per §10, not rely on
  the logger to scrub content for them.
- **Preload's hand-duplicated channel list doesn't carry over.**
  `electron/preload/preload.js` duplicates `ipc-channels.js`'s contents by
  hand because that preload script is loaded raw (not bundled) and sandboxed
  preloads can't `require()` arbitrary project files. Forge's Vite plugin
  bundles `src/preload/index.ts` through Vite, so it *can* `import` from
  `src/shared/ipc-channels.ts` directly — Vite inlines the import at build
  time. Reusing the hand-duplication workaround itself in Phase 1 would be
  reintroducing a problem the new toolchain already solves; `ipc-channels.ts`
  stays single-sourced.
- **Not examined in depth for Phase 1 (out of this phase's scope, flagged for
  whoever plans later phases):** `docai/modules/business/payroll.py`,
  `docai/modules/{word,excel,pptx,pdf,image}/*`, `docai/pipeline/editing.py`
  contain real, working document-processing business logic that Phase 5's
  file/editor work and Phase 4's agent tools will likely want to port the
  *logic* of into TypeScript (mammoth/docx/exceljs/pdfjs-dist/sharp per §2) —
  none of it is Node/Electron code so none of it is a direct file-level port,
  and none of it is Phase 1's concern (Phase 1 touches no file I/O or
  document logic at all), but it's real prior work later-phase planning
  should read before reinventing payroll/Excel/Word handling from zero.
  Likewise `electron/renderer/js/strings.js`'s `Settings.TAB_BUSINESS`/
  `TAB_LIMITS`/`PLAN_PRO`/`PLAN_FREE`/`DocCreation.UPGRADE_PRO` and
  `Sidebar.TAB_FILE`/`TAB_FOLDER` encode the *old* product's shape — a
  single-assistant, Pro/Free-quota, file-centric app with a 2-mode sidebar —
  which conflicts with SPEC.md's wallet/token-billing, multi-staff,
  3-mode-sidebar (Chat/Thư mục/Đội) model in §5/§6/§8. None of this is Phase
  1's concern either (Phase 1 ships no Settings or Sidebar screen), but
  whoever plans Phase 2 (Settings) and Phase 3 (sidebar/Đội) should not port
  these specific strings/tabs — they describe a different product.

### 2. Module/file breakdown

Paths below assume SPEC.md §4's `mazentas/` tree is laid out at **this repo's
own root** (i.e. `src/main/index.ts` → `D:\Tools\DocAI\DocAi\docai-desktop-app\src\main\index.ts`),
not nested under a `mazentas/` subfolder, and that it will eventually replace
`docai/` + `electron/` in place. **This is an assumption, not a confirmed
decision** — flagged above. If the repo-layout question resolves the other way
("own repo" / nested `mazentas/`), every path below shifts by that one prefix
and nothing else changes.

| Path | Responsibility | Key exported interface |
|---|---|---|
| `forge.config.ts` | Forge config: Vite plugin (main/preload/renderer configs below), `@electron/fuses` plugin with the four fuses §10 lists (`RunAsNode: false`, `EnableCookieEncryption: true`, `OnlyLoadAppFromAsar: true`, `EnableNodeCliInspectArguments: false`), Windows Squirrel/MSI maker for `npm run make` | — |
| `vite.main.config.ts`, `vite.preload.config.ts`, `vite.renderer.config.ts` | Forge-Vite's required three build configs | — |
| `tsconfig.json` (+ `tsconfig.main.json`/`tsconfig.renderer.json` via project references) | `strict: true` everywhere; renderer config has `lib: ["DOM"]` and no `node` types; main config has `types: ["node"]` and no `DOM` — this is how "renderer can't touch Node" gets enforced at the type level, not just at runtime | — |
| `package.json` | Exact-pinned latest-patch deps per §2 (`electron@45.6.1` exact, not `^45.6.1`); `scripts.typecheck/lint/test/e2e/make` wired to the tools below | — |
| `src/shared/ipc-channels.ts` | Single enum/const object of every IPC channel name, one entry per handler that will ever exist across all 8 phases, even though only a couple resolve to real handlers yet. This is the contract later phases extend, not replace. | `export const IPC = { app: { getVersion: 'app:getVersion', ping: 'app:ping' }, auth: {...}, chat: {...}, ... } as const` — Phase 1 only *implements* `app.getVersion`/`app.ping`; it declares the rest of the namespace as typed placeholders so Phase 2+ don't invent a parallel naming scheme |
| `src/shared/types.ts` | Cross-process types: `IpcResult<T> = { ok: true; data: T } \| { ok: false; error: { code: string; message: string } }`, `AppInfo`, plus `GatewayErrorCode` union (`'provider_down' \| 'wallet_empty' \| 'limit_reached' \| 'session_expired' \| 'rate_limited'`) lifted verbatim from §7 so later phases don't redefine it differently | as above |
| `src/main/security/window-config.ts` | Factory `createSecureWindowOptions(): BrowserWindowConstructorOptions` returning exactly §10's flags: `contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true`, plus `titleBarStyle: 'hidden'` + `titleBarOverlay` (see design-fidelity note on frameless chrome). **Adapted from** `electron/main/main.js`'s `webPreferences` + `electron/main/constants.js`'s `WINDOW_WIDTH/HEIGHT/MIN_WIDTH/MIN_HEIGHT`/`WINDOW_BACKGROUND_COLOR` — adds the missing `sandbox: true` and frameless/titlebar options those didn't have. | `createSecureWindowOptions()` |
| `src/main/logger.ts` | Scoped file logger, one call site style `getLogger('main')`/`getLogger('db')` etc., split into an all-levels file and a warn+ file under `%APPDATA%/Mazentas/logs/`. **Adapted from** `electron/main/logger.js`'s shape (reusable), but scope narrowed per §10: callers may only log event codes/ids, never raw `message` text containing file or chat content — the existing named-key masking is kept as defense-in-depth, not relied on as the only safeguard. | `getLogger(name: string): { debug/info/warn/error(code: string, meta?: Record<string, unknown>): void }` |
| `src/main/security/csp.ts` | Registers `session.defaultSession.webRequest.onHeadersReceived` to set `Content-Security-Policy: default-src 'self'; connect-src 'self' <gateway-origin>; ...` per §10; origin list comes from one `GATEWAY_ORIGIN` env/config value | `applyContentSecurityPolicy(session, gatewayOrigin: string)` |
| `src/main/security/navigation-guard.ts` | `will-navigate`/`new-window`/`setWindowOpenHandler` denial per §10 ("chặn mở cửa sổ mới và điều hướng lạ"), plus the `shell.openExternal` allow-list hook later phases (Nạp tiền ↗, Figma-less external links) will call into | `installNavigationGuard(window, allowedExternalOrigins: string[])` |
| `src/preload/index.ts` | `contextBridge.exposeInMainWorld('mazentas', api)`; Phase 1's `api` only has `getVersion()` and `ping()`, both typed from `ipc-channels.ts` | `window.mazentas: { getVersion(): Promise<IpcResult<AppInfo>>; ping(): Promise<IpcResult<'pong'>> }` (declared in `src/renderer/types/global.d.ts`) |
| `src/main/ipc/app.ts` | Registers the two Phase-1 IPC handlers; each validates its (empty) input with `zod` and checks `event.senderFrame` against the main window's frame before replying, establishing the pattern every later `ipc/*.ts` file must copy | `registerAppIpc(ipcMain, mainWindow)` |
| `src/main/index.ts` | App entry: creates the window via `window-config.ts`, applies CSP, installs the nav guard, calls `registerAppIpc`, opens the DB (`db/client.ts`), and — in dev/test only — boots `gateway/mock-server.ts` | — |
| `src/db/schema.ts` | Full Drizzle schema for **every** table in SPEC.md §5 (`staff, channel, message, system_notice, task, task_input, file, file_version, change_set, revision_round, usage, notebook, folder, rag_chunk, setting`), including the `sqlite-vec` virtual table for `rag_chunk.embedding`. Defining the whole schema now (rather than growing it phase-by-phase) is deliberate: it is pure data-shape work with no service-layer dependency, and it lets every later phase's migration just be additive. | one Drizzle table export per table name above |
| `src/db/migrations/0001_init.ts` (+ drizzle-kit generated `meta/`) | Creates every table from `schema.ts` in one migration | — |
| `src/main/db/client.ts` | Opens `better-sqlite3` at `%APPDATA%/Mazentas/mazentas.db` (overridable via `MAZENTAS_DB_PATH` env for tests), copies the file to `*.bak` before running pending migrations (§11's "sao lưu file DB trước"), returns the Drizzle instance. **Note:** this is SPEC.md's literal path, not the existing `%APPDATA%/MazentasAIWorkspace/...` folder `electron/main/constants.js`/`docai/app/constants.py` use for logs/config — see conflict note below, SPEC.md wins. The one-time-migrate-old-path shape in `docai/account/config.py` is a reusable pattern for *later* if that folder-name split ever needs reconciling, not applicable yet since there's no pre-existing DB. | `openDatabase(path?: string): { db: DrizzleDatabase; migrate(): void }` |
| `src/main/gateway/mock-server.ts` | Local HTTP server for dev/test only (never bundled into the production `make` output — see design note below). Phase 1 implements `GET /health` and a 501 stub for every other route in §3/§7/§8 (`/auth`, `/wallet`, `/llm/stream`, `/kho`, `/prices`) so the *shape* exists and later phases fill one route each. | `startMockGateway(port?: number): { url: string; close(): Promise<void> }` |
| `src/main/gateway/client.ts` | Thin typed `fetch`/SSE wrapper reading `MAZENTAS_GATEWAY_URL` (defaults to the real Gateway's URL in production, overridden to the mock server's URL in tests). Phase 1 only implements `health(): Promise<boolean>`; `/llm/stream`'s SSE client is Phase 4's job, `/auth` Phase 2's, `/wallet`+`/kho`+`/prices` Phase 3/6's. | `gatewayClient(baseUrl: string): { health(): Promise<boolean> }` |
| `src/renderer/styles/tokens.css` | CSS variables for color, font, radius, spacing, shadow — see §5 below for the exact values pulled from the design file, not invented | `:root { --color-primary: #4F46E5; ... }` |
| `src/renderer/assets/fonts/*.woff2` + `@font-face` block (in `tokens.css` or a sibling `fonts.css`) | Self-hosted Inter/JetBrains Mono (Source Serif 4 deferred — see design note) so the strict CSP's `default-src 'self'` holds without a Google Fonts exception | — |
| `src/renderer/locales/vi.json` | Flat-namespaced i18n strings: `{ "app": { "name": "Mazentas AI Workspace" }, "common": {...} }`. Phase 1 only needs the `app.*` keys; every later phase adds its own top-level namespace (`auth.*`, `home.*`, `chat.*`, `team.*`, `kho.*`, `settings.*`, `editor.*`, `systemNotice.*`, `ec.*`) rather than inventing a different file or convention. | — |
| `src/renderer/locales/index.ts` | `t(key: string): string` reading the one bundled `vi.json` (no runtime locale switching needed yet — v1 ships Vietnamese only per §1 — but the function signature doesn't hardcode "vi" so Settings' future language field in Phase 2 isn't blocked by this) | `t(key: string): string` |
| `src/renderer/app/layout/Shell.tsx` | The **structural** three-pane chrome only: sidebar slot (248px), AI-panel slot (width token — see discrepancy note), main-content slot. Deliberately renders no real screen content (no Phase owns a screen yet) — just empty placeholder regions sized correctly so Phase 2/3's real screens drop in without re-deriving the grid. | `<Shell sidebar={...} aiPanel={...} main={...} />` |
| `src/renderer/app/router.tsx` | Minimal router (single root route rendering `Shell` with placeholder children reading `t('app.name')`) — no `/auth`, `/home`, `/chat` routes yet, those are Phase 2/3 | — |
| `src/renderer/main.tsx` | React root mount | — |
| `tests/unit/db-migration.spec.ts` | Vitest: `openDatabase` on a temp path creates all 15 tables, re-running `migrate()` is a no-op | — |
| `tests/unit/mock-gateway.spec.ts` | Vitest: `startMockGateway().url` answers `/health` with 200, unimplemented routes answer 501, `close()` releases the port | — |
| `tests/unit/ipc-contract.spec.ts` | Vitest: every channel name in `ipc-channels.ts` is a string constant (no duplicates), `registerAppIpc` rejects a call whose `senderFrame` isn't the main window | — |
| `tests/e2e/app-launch.spec.ts` | Playwright-Electron: app launches, window title matches `vi.json`'s `app.name`, `window.mazentas` exists and `nodeIntegration`/`require` do **not** exist in the renderer context, response headers include the CSP | — |

Deliberately **not** created in Phase 1 (listed in §4's tree but belonging to
later phases, so I'm not scaffolding empty files for them prematurely):
`src/main/services/*`, `src/main/agents/*`, `src/main/queue/*`,
`src/main/workers/*`, `src/main/ipc/{auth,chat,file,team,kho,wallet,settings}.ts`,
`src/shared/prices.ts`, `src/shared/rules.ts`, `src/renderer/screens/*`,
`src/renderer/components/*` (beyond `Shell.tsx`).

### 3. Build order within the phase

1. `package.json` + `tsconfig*.json` + `forge.config.ts` + three `vite.*.config.ts` —
   nothing compiles without this skeleton.
2. `src/shared/ipc-channels.ts` + `src/shared/types.ts` — contracts first, so
   preload and main are typed against the same source from the start.
3. `src/main/security/window-config.ts`, `csp.ts`, `navigation-guard.ts` —
   security must exist before a window is ever created, not bolted on after.
4. `src/preload/index.ts` — depends on the IPC contract (step 2).
5. `src/main/ipc/app.ts` — the one real handler; depends on the IPC contract.
6. `src/db/schema.ts` → `src/db/migrations/0001_init.ts` → `src/main/db/client.ts` —
   schema before migration before the client that runs it.
7. `src/main/gateway/mock-server.ts` → `src/main/gateway/client.ts` — server
   before the client that talks to it, so the client's health check has
   something to hit in tests.
8. `src/main/index.ts` — wires 3–7 together into the actual running app; must
   come after all of them exist.
9. `src/renderer/styles/tokens.css` + self-hosted fonts + `locales/vi.json` +
   `locales/index.ts` — the renderer's static assets, no code depends on them
   yet but `Shell.tsx` does.
10. `src/renderer/app/layout/Shell.tsx` → `router.tsx` → `main.tsx` — shell
    before router before mount.
11. Tests (`tests/unit/*`, `tests/e2e/app-launch.spec.ts`) last, once there's
    something real to assert against; writing them earlier against a
    nonexistent API would just mean rewriting them.
12. Wire `npm run typecheck/lint/test/e2e/make` in `package.json.scripts` and
    confirm all five pass — this is the phase's actual exit gate, done last on
    purpose.

### 4. Cross-phase dependencies

**Assumes:** nothing — this is the first phase. The one thing it assumes
without being told is the repo-layout question flagged at the top of this
document (new app at this repo's root vs. a separate `mazentas/` location);
that assumption should be confirmed before anyone starts Phase 1 for real, not
after.

**Deliberately defers, naming the exact phase that owns it:**
- Every actual screen (`/auth/*`, `/home`, `/chat/*`, `/team`, `/kho`, `/settings`,
  `/editor/:fileId`) — owned by Phases 2, 3, 5 per §6. Phase 1's `Shell.tsx`
  only reserves the layout slots.
- `AuthService`, `ChatService`, `FileService`, `WalletService`, `KhoService`,
  and their `src/main/ipc/{auth,chat,file,team,kho,wallet,settings}.ts`
  handlers — none exist yet; Phase 1 only reserves their channel names in
  `ipc-channels.ts` so Phase 2+ don't bikeshed naming.
- `AgentRuntime`, `deputy.ts` (Mazen), `staff.ts`, `prompts/`, `tools/`,
  `TaskQueue`, `FileLock`, `crash-recovery.ts` — all Phase 4 (TaskQueue/FileLock)
  and Phase 4/7 (crash-recovery, per EC-33).
- `workers/{office,pdf,ocr,rag-index}.ts` (`utilityProcess` workers) — Phase 5.
- Filling in the mock Gateway's real `/auth`, `/llm/stream`, `/wallet`, `/kho`,
  `/prices` route bodies (Phase 1 only stubs them 501) — `/auth` is Phase 2's
  job, `/llm/stream` Phase 4's, `/wallet`+`/prices` Phase 6's, `/kho` Phase 3's.
  Phase 1's contribution is that the route *shape* and the `GatewayErrorCode`
  union already exist, so each phase adds one handler instead of inventing the
  mock server's structure.
- `src/shared/prices.ts` (the §8 default price table) and `src/shared/rules.ts`
  (wallet/limit business rules) — both Phase 6, since nothing before it reads
  them.
- `update-electron-app`/`electron-updater` wiring and code signing — Phase 8.
  Phase 1's `npm run make` only has to produce an unsigned installer.
- Tray/`Notifier` (EC-35, Windows notifications) — Phase 7.

### 5. Design fidelity notes

No screen in §6's table belongs to Phase 1, so there is no single design frame
to match pixel-for-pixel. What Phase 1 *does* have to match is the structural
chrome and the token values, pulled from `project/DocAI UI v4 - Electron.dc.html`
(read directly, not from memory of SPEC.md's prose table):

- **Sidebar:** `.side { width: 248px; background: #F8F9FB; border-right: 1px solid #E7E9EE; padding: 12px; }` —
  confirms §2's "thanh bên rộng 248px" exactly. Segmented 3-mode control
  (`.seg`) and the bottom usage/wallet widget (`.usage`, `.bar`) belong to
  Phase 3, but Phase 1's `Shell.tsx` should size the sidebar slot to this exact
  248px + background/border so Phase 3 doesn't have to touch the shell itself.
- **Window chrome is frameless with a custom tab strip baked into page content**
  (`.tb { height: 40px; background: #ECEEF3; }` holding `.tabs`/`.tab`/`.tab-add`
  and a right-aligned `.tb-r` zone for window controls) — **not** an OS-native
  titlebar. Phase 1 must set the `BrowserWindow` to `titleBarStyle: 'hidden'`
  with a `titleBarOverlay` (for native Win11 min/max/close) and reserve a
  `-webkit-app-region: drag` zone, but the tab-strip UI itself (opening/closing
  document tabs) is Phase 3 (home "+" new tab) and Phase 5 (editor tabs)
  content — Phase 1 only needs the frameless window to exist, not the tabs.
- **AI/chat panel width — CORRECTED, Peter→Gwen→Kathy gated cycle Round 1
  (2026-12-08).** The Round 1 text below treated `.chat { width: 380px; }`
  as "the" AI panel and reported finding no 340px value anywhere in the
  design — **that was a search miss, not a real discrepancy.** Kathy's
  UI-fidelity report flagged it: `.aip { width: 340px; }` is in the design's
  own CSS too (confirmed independently this round by reading
  `project/Mazentas - Kho nhân viên.dc.html`'s `<style>` block directly,
  which the whole design system shares across every `.dc.html` file) — it's
  the editor's own AI/reasoning side-panel class (`.ed-body { ... } .aip {
  width: 340px; ...}`), a *different* UI slot than `.chat` (380px), which is
  the document-editor's embedded chat column next to a specific open
  document (E4–E6/editor frames' "chat beside the paper" layout). SPEC.md
  §2's "panel AI rộng 340px" matches `.aip` exactly — there never was a
  spec/design conflict here, just two different named panels in the design
  that happen to both loosely read as "the AI panel" out of context.
  `tokens.css`'s `--ai-panel-width: 340px` (used by `Shell.tsx`'s
  `.shell-ai-panel` slot) was already the correct number by coincidence; no
  code change was needed, only this note's correction. `.chat`'s 380px is a
  distinct, still-unbuilt Phase 5 editor concern (the embedded chat-next-to-
  document column), not something any Phase 1–4 component should read
  `--ai-panel-width` for. Original Round 1 text, kept for history below.
- **AI/chat panel width (Round 1 original text, since corrected above) —
  spec vs. design disagree, flagging rather than guessing:** SPEC.md §2
  states "panel AI rộng 340px". The actual design CSS in
  `DocAI UI v4 - Electron.dc.html` has `.chat { width: 380px; }` for the
  chat column that sits beside the document editor (E4–E6 / editor frames).
  I have not found a 340px value anywhere in the design file. Per this
  mission's own rule ("khi spec và thiết kế khác nhau thì hỏi, không tự đoán"),
  **this needs a decision from Huy/the user before Phase 3 (chat UI) or
  Phase 5 (editor + chat column) lock in real pixel widths.** Phase 1 should
  not hardcode either number into a component — it should expose
  `--ai-panel-width` as a CSS variable in `tokens.css` set to SPEC.md's stated
  340px (since that's the only value actually written down as a decision, vs.
  380px which is only an artifact of one mockup frame), with a code comment
  pointing at this exact discrepancy so whoever builds Phase 3/5 sees it
  before shipping a screen against the wrong number.
- **Color tokens** (read from the design's `<style>` block, not invented):
  - Primary: `#4F46E5`; brand gradient stops `#4F46E5 → #7C3AED → #C026D3`
    (used on `.logo`, `.ai-dot`, `.send` button, `.usage .bar i`) — Phase 1's
    `tokens.css` should expose this as a gradient token
    (`--gradient-brand: linear-gradient(135deg, #4F46E5, #7C3AED 60%, #C026D3)`),
    not just a flat `--color-primary`, because several components reuse the
    exact 3-stop gradient, not a 2-stop one.
  - Text: `#0F172A` (primary), `#475569` (muted/secondary), `#64748B` (subtle,
    e.g. placeholder text).
  - Borders: design uses several near-identical light grays depending on
    context (`#E1E4EA`, `#E6E8EE`, `#E7E9EE`, `#EEF0F3`, `#E2E5EC`) — Phase 1
    should not collapse these into one `--color-border` token; keep at least
    `--color-border-strong` (#E1E4EA-ish, used on buttons/composer) and
    `--color-border-subtle` (#EEF0F3-ish, used on internal dividers) so later
    phases can tell which one a given component actually used.
  - Surfaces: app background `#EEF0F5` with two radial gradients (top-left
    `#E6E9FF`, top-right `#F3E8FF`); sidebar `#F8F9FB`; main content white
    `#fff`; document-panel background `#F3F4F7`.
  - Semantic: success bg `#DCFCE7`/text `#15803D`/badge-approved bg `#F0FDF4`
    border `#BBF7D0` text `#166534`; warning bg `#FFFBEB` border `#FDE68A`
    text `#78350F`; danger `#DC2626`.
- **Typography:** the design loads Inter (400/500/600/700/800), JetBrains Mono
  (400/500/600, used for the frame-number chips, keyboard-shortcut hints, and
  monospace numbers like token/usage counts), and Source Serif 4 (400/600,
  used only inside the document "paper" preview, i.e. Phase 5 editor content —
  not main UI chrome). Phase 1 only needs Inter + JetBrains Mono self-hosted;
  Source Serif 4 can wait for Phase 5 since nothing in the structural shell
  uses it.
- **Security-vs-design resolution (not an open question, a clear call):** the
  design's own HTML loads all three font families from
  `fonts.googleapis.com`/`fonts.gstatic.com` via `<link>` tags. SPEC.md §10 is
  unambiguous that the CSP is "chỉ `self`", with `connect-src` restricted to
  the Gateway only — there is no stated exception for a fonts CDN. Phase 1
  therefore self-hosts the font files under `src/renderer/assets/fonts/` and
  does **not** reproduce the design mockup's Google Fonts `<link>` tags; this
  is a resolved security requirement, not a design-fidelity gap, so it is not
  being flagged as an open question.
- **Radii/shadows:** buttons/inputs mostly `border-radius: 8–12px`; pills
  (`.plan-pill`, `.newchat .kbd` container, `.sug button`) use `999px`; cards
  use soft multi-layer shadows like
  `0 1px 2px rgba(15,23,42,0.04), 0 12px 28px -18px rgba(30,27,75,0.25)` —
  worth capturing as `--shadow-card`/`--shadow-floating` tokens now since
  every later phase's cards (`TaskCard`, `ReviewCard`, `SystemNotice`) reuse
  this exact shadow language per the design, not a generic Material-style one.

### 6. Acceptance criteria

All five §11 commands must run and pass, scoped to what actually exists in
Phase 1:

- `npm run typecheck` — TypeScript strict across `src/main`, `src/preload`,
  `src/renderer`, `src/shared`, `src/db`, zero errors. Renderer config must not
  be able to resolve `node:*`/`electron` main-process types (proves the
  renderer-can't-touch-Node rule at the type layer, not just at runtime).
- `npm run lint` — ESLint clean, zero warnings, on every file created above.
- `npm test` (Vitest) — `tests/unit/db-migration.spec.ts`,
  `tests/unit/mock-gateway.spec.ts`, `tests/unit/ipc-contract.spec.ts` all
  green.
- `npm run e2e` (Playwright-Electron) — `tests/e2e/app-launch.spec.ts` green:
  window opens, title from `vi.json`, `window.mazentas` present and typed,
  `nodeIntegration`/`require`/`process` absent from the renderer's `window`,
  response headers carry the CSP string. No `ec-XX-*` test belongs to Phase 1
  — per §12's own table, the first `ec-XX` tests (EC-23, EC-25, EC-26) are
  Phase 2's gate, not Phase 1's. (No test catalog from Gwen exists yet to
  cross-reference IDs against — flagged above — so this is derived directly
  from §12's "Xong khi" column for Phase 1 and Phase 2.)
- `npm run make` — Electron Forge produces a Windows installer (Squirrel or
  MSI) without error. It does not need to be code-signed (that's Phase 8) and
  does not need to contain the mock Gateway (that's dev/test-only tooling, not
  a shipped artifact — see module breakdown note on `mock-server.ts`).
- Manual/launch criterion from §12's "Xong khi": "App mở được" — the packaged
  or dev-run app opens to a visible window showing the Phase-1 structural
  shell (sidebar slot, AI-panel slot, main slot, frameless custom titlebar)
  without crashing, with no console errors from CSP violations or preload
  failures.

### 7. Round 1 implementation — what was actually built

**Repo-layout decision, confirmed (not re-derived every run from here on):**
SPEC.md §4's `mazentas/` tree lives at **this repo's own root** —
`src/main/index.ts` is literally
`D:\Tools\DocAI\DocAi\docai-desktop-app\src\main\index.ts`, not nested under a
`mazentas/` subfolder. `package.json`, `forge.config.ts`, `tsconfig*.json` etc.
are all at repo root, alongside (not inside) the pre-existing `docai/` and
`electron/` trees, which are untouched. This was the planning run's flagged
assumption; it's now load-bearing, not provisional.

**Files written this round** (every path below is new; none existed before
this round): `package.json` (rewritten from the old bare-`electron`
scaffold), `tsconfig.base.json`, `tsconfig.main.json`, `tsconfig.renderer.json`,
`tsconfig.e2e.json`, `tsconfig.json`, `forge.config.ts`, `vite.main.config.ts`,
`vite.preload.config.ts`, `vite.renderer.config.ts`, `vitest.config.ts`,
`playwright.config.ts`, `eslint.config.mjs`, `drizzle.config.ts`, `index.html`,
`.gitignore` (extended), plus every `src/`/`tests/` path listed in §2's module
table. `npm install` pulled 336 packages; `npx drizzle-kit generate` produced
`src/db/migrations/0000_salty_the_phantom.sql` + `meta/` (drizzle-kit's own
random-word naming convention — the plan's placeholder name
`0001_init.ts` was a guess before the real tool ran; the actual artifact is
SQL, consumed by `drizzle-orm/better-sqlite3/migrator`, not a hand-written
`.ts` file).

**Build commands run and their results (all three — `typecheck`, `lint`,
`make` — green; `test`/`e2e` deliberately not run by me, per my mandate —
that's Gwen's job next):**
- `npm run typecheck` — clean across `tsconfig.main.json` (main/preload/
  shared/db/tests-unit), `tsconfig.renderer.json` (renderer+shared, DOM lib,
  no `node` types — the renderer-can't-touch-Node rule holds at the type
  layer), and `tsconfig.e2e.json` (a third config added this round — see
  Build Notes below for why e2e needed its own).
- `npm run lint` — `eslint . --max-warnings 0` clean. `eslint.config.mjs`
  scopes Node globals to `src/main`/`src/preload`/`src/shared`/`src/db` and
  browser globals + `eslint-plugin-react-hooks`/`react-refresh` to
  `src/renderer`; `docai/**`/`electron/**` are explicitly excluded from lint
  (old code, different conventions, not this phase's to touch).
- `npm run make` — produced
  `out/make/squirrel.windows/x64/Mazentas AI Workspace-0.1.0 Setup.exe`
  (unsigned, as Phase 1 requires). One environmental note, not a code bug:
  `@electron/get`'s re-fetch of `SHASUMS256.txt` from
  `github.com/electron/electron/releases` (done on every `make`, even though
  the 158 MB Electron zip itself is cached under
  `%LOCALAPPDATA%/electron/Cache`) was flaky twice in a row before succeeding
  — direct `fetch()` to the same URL from this machine returned 200
  consistently, so this looks like transient network flakiness on Forge's
  side of the call, not a config problem; worth a retry if Gwen's `make` run
  (if she re-runs it) hits the same `fetch failed` error.

**Build Notes — deviations from the planning run's literal module table,
and why (none of these are spec/design conflicts; all are toolchain-reality
fixes discovered by actually building it):**
1. **TypeScript pinned to 6.0.3, not the literal-latest 7.0.2.** `npm view
   typescript version` returns `7.0.2` as latest-stable today, but
   `typescript-eslint@8.74.0` (also latest-stable) peer-requires
   `typescript@>=4.8.4 <6.1.0` — no released `typescript-eslint` yet supports
   TS7 (confirmed: its `canary`/`rc-v8` dist-tags are also pre-TS7). Pinning
   literal-latest would make `npm run lint` impossible to run at all, so
   6.0.3 (latest version the lint toolchain actually supports) is pinned
   instead. This is a real, dated ecosystem-compatibility fact as of
   2026-12-07, not a guess — flagging for whoever revisits pins later, since
   typescript-eslint catching up to TS7 would let this move to 7.x.
2. **`tsconfig.main.json`/`tsconfig.renderer.json` use `module: "ESNext",
   moduleResolution: "Bundler"`, not `NodeNext`.** `NodeNext` forces
   CommonJS-by-default on every `.ts` file (since `package.json` has no
   `"type": "module"`, which main-process `.cjs` output needs — see point 4),
   which conflicts with `verbatimModuleSyntax: true` on every `import`/
   `export` statement in the codebase. Since none of these files are run
   directly by plain `node`/`tsc` output — Vite bundles all of them — treating
   them as Bundler-resolved ESM for type-checking purposes matches how Vite
   actually treats them, with no behavior change.
3. **A third `tsconfig.e2e.json` was added** (not in the planning run's
   table, which only listed two). `tests/e2e/*.spec.ts` needs the DOM lib
   (for `window.mazentas` in-page `evaluate()` callbacks) but also Node types
   (for the test runner itself, `path.join`, etc.) — a combination neither
   `tsconfig.main.json` (no DOM) nor `tsconfig.renderer.json` (no Node) covers
   alone. `npm run typecheck` runs all three configs in sequence.
4. **Main/preload bundles are named `main.cjs`/`preload.cjs`, not `main.js`/
   `preload.js`.** `@electron-forge/plugin-vite@8.0.1`'s own source
   (`VitePlugin.js`'s `assertMainEntryExists`) states the plugin always emits
   main/preload as `.cjs` specifically so Electron loads them as CommonJS
   even if a project's `package.json` ever sets `"type": "module"` — this is
   the current version's actual convention, not a bug to work around.
   `package.json`'s `"main"` field, `window-config.ts`'s `resolvePreloadPath`,
   and the e2e test's `electron.launch()` args all use `.cjs`.
5. **`vite.main.config.ts`/`vite.preload.config.ts` set `build.lib`/
   `rollupOptions.output` explicitly** rather than relying on the plugin's
   defaults, which name output `[entry-basename].cjs` (i.e. `index.cjs` for
   both `src/main/index.ts` and `src/preload/index.ts`) — not tied to the
   Forge `target` name at all. Reading `forgeConfigSelf.entry` to set this
   needed a local-cast workaround instead of the officially-documented
   `ConfigEnv<'build'>` cast: `@electron-forge/plugin-vite`'s own
   `forge-vite-env.d.ts` declares `ConfigEnv<K>` as generic, but
   `vite@8.4.1`'s real `ConfigEnv` interface is *not* generic — TypeScript
   refuses the declaration merge ("All declarations of 'ConfigEnv' must have
   identical type parameters"). This is a genuine version-skew gap between
   two packages both pinned to their own latest-patch; noted in
   `vite.main.config.ts`'s own comment for whoever revisits it once the
   ecosystem catches up.
6. **`package.json` needed an explicit `"author"` field** — `MakerSquirrel`'s
   underlying `electron-winstaller` refuses to build a `.nuspec` without one
   ("Authors is required"). Set to `"Mazentas"`; not a design/spec decision,
   just what the installer tooling requires to run at all.

**Not run by this agent (per mandate):** `npm test`, `npm run e2e`. This
round is handed to Gwen next; her results go in the Loop log table above,
not re-derived by Peter.

### 8. Round 2 fix — the Round 1 crash, root cause and fix

Gwen's Round 1 report (Loop log row 1) found `npm run e2e` crashing before
any window opened: `0/1`, against `21/21` unit tests, for a combined
`21/22` (95.5%). This section is the detail behind Round 2's fix; the Loop
log row 2 summary above is the short version.

**Root cause, confirmed by direct repro (not just inferred from the
stack trace):** `src/main/db/client.ts`'s old `MIGRATIONS_FOLDER =
path.join(__dirname, '..', '..', 'db', 'migrations')` is correct when this
file runs as unbundled TS source (Vitest: `__dirname` = `src/main/db`, so
`../../db/migrations` → `src/db/migrations`, which exists) but wrong once
Vite bundles `src/main/index.ts`'s whole module graph into the single file
`.vite/build/main.cjs` — every module's `__dirname` reference in that
bundle evaluates to the *bundle's own* directory (`.vite/build`), not the
original source file's directory, so the same expression resolved to
`<repo-root>/db/migrations`, which never existed. Running
`electron .vite/build/main.cjs` by hand reproduced Gwen's exact failure:
`Error: Can't find meta/_journal.json file`, thrown inside
`openDatabase().migrate()`, un-caught inside `app.whenReady().then(async
() => {...})` in `src/main/index.ts` — an `UnhandledPromiseRejectionWarning`
that kills the process before `createWindow()` ever runs, which is why
Playwright's `app.firstWindow()` timed out.

**Fix, part 1 — ship the migration files where the bundled code can find
them:** added a small Vite plugin, `copyMigrationsPlugin()` (named
`mazentas:copy-migrations`), to `vite.main.config.ts`, hooked on
`closeBundle` so it runs on every build (including `electron-forge start`'s
watch rebuilds, not just `make`/`package`). It copies
`src/db/migrations/**` (the `.sql` file + drizzle-kit's `meta/` journal)
into `.vite/build/db/migrations` — a sibling of the bundled `main.cjs`
itself. No `forge.config.ts` `packagerConfig.extraResource` entry was
needed: Forge's packager already copies the entire `.vite/**` tree into the
packaged app (`VitePlugin.js`'s `resolveForgeConfig` sets
`packagerConfig.ignore` to keep exactly that and nothing else), so whatever
lands under `.vite/build` at build time is already shipped.

**Fix, part 2 — resolve the path the bundle can actually use:**
`resolveMigrationsFolder()` in `src/main/db/client.ts` now tries
`path.join(__dirname, 'db', 'migrations')` first (the bundled layout —
`__dirname` reliably collapses to `.vite/build` once bundled, and that's
exactly where the plugin above puts the files) and only falls back to the
old `path.join(__dirname, '..', '..', 'db', 'migrations')` traversal if
that doesn't exist (the Vitest/unbundled case). An env override
(`MAZENTAS_MIGRATIONS_PATH`) is kept for tests/dev that need a specific
path.

**A second, related bug the first fix exposed (not previously visible
because the app died earlier):** once the migration crash was gone, the
app still failed — now on `loadFile`/`preload`, both of which built their
path off `app.getAppPath()`. Confirmed by repro: `app.getAppPath()`
returns the *launch script's own directory* (`.vite/build`) rather than
the project root when Electron is launched with a bare script-file path —
exactly what both Playwright's `_electron.launch()` and a manual
`electron .vite/build/main.cjs` repro do (there's no directory-with-
package.json argument for Electron to resolve an app root from in that
launch style). This made `window-config.ts`'s `resolvePreloadPath()` and
`index.ts`'s renderer `loadFile()` resolve to double-nested, nonexistent
paths (`.vite/build/.vite/build/preload.cjs`, `.vite/build/.vite/renderer/
main_window/index.html`). Fixed the same way as the migrations path: both
now resolve relative to `__dirname` (the bundle's own directory) instead
of `app.getAppPath()` — `resolvePreloadPath()` dropped its `appRoot`
parameter entirely (now `resolvePreloadPath()`, no args), and `index.ts`'s
`loadFile` call uses `path.join(__dirname, '..', 'renderer',
MAIN_WINDOW_VITE_NAME, 'index.html')`. One existing test,
`tests/unit/window-config.spec.ts` (added by Gwen in Round 1), needed a
one-line update to match the new no-argument signature — the only `tests/`
edit this round, made because the API it exercises changed, not a rewrite
of her suite.

**Verification (Peter, this round — not Gwen's re-run yet):**
- Direct repro: `electron .vite/build/main.cjs` run by hand, no crash, no
  `UnhandledPromiseRejectionWarning` (only benign GPU/network-service log
  noise expected in a headless/sandboxed environment).
- `npm test` — 21/21 (unchanged, no regression).
- `npm run e2e` — 1/1, run twice (once against an `electron-forge package`
  build, once against a full `npm run make` build) to make sure the fix
  holds for both the dev-style bundle and the actual installer's packaged
  bundle, not just one of them.
- `npm run typecheck` / `npm run lint` / `npm run make` all still green.

**Acceptance criteria note:** this closes the gap in §6's acceptance
criteria above — `npm run e2e` now actually exercises
`tests/e2e/app-launch.spec.ts` instead of timing out, and the §12 manual
criterion "App mở được" now holds for a real packaged build, not just for
`typecheck`/`lint`/`make` succeeding independently of whether the app can
start.

---

## Phase 2 — Tài khoản

### 1. Scope recap

From SPEC.md §12 row 2: **Việc chính:** "E1 (đăng nhập/đăng ký/quên mật khẩu 3
bước), E12 Cài đặt (đổi mật khẩu luôn hỏi mật khẩu cũ)." **Xong khi:** passes
EC-23, EC-25, EC-26. Concretely, per the design artifact's frames 1.1–1.9
(`/auth/*`) and 12.1–12.3 (`/settings`):

1. Login (1.1), signup (1.2), activation code (1.3) — new account can't reach
   the app until activated.
2. Forgot-password 3-step flow: email entry (1.7) → 6-digit code (1.8) → new
   password (1.9), with EC-26 (identical neutral wording whether or not the
   email has an account) and EC-25 (resend shown as a countdown, not an
   immediately-clickable link) both holding.
3. Settings (12.1): exactly 5 cards — Tài khoản, Ngôn ngữ, Thư mục mặc định,
   Quyền riêng tư & dữ liệu, Đăng xuất. No plan/quota UI (design's own note:
   "Không có gói hay hạn mức ở đây").
4. Change-password dialog (12.3, EC-23): always requires the current password,
   re-checked server-side, not just validated client-side.
5. Logout confirmation (12.2): a stub acknowledging EC-02 ("if tasks are
   running, ask before stopping them") without the real task-count wiring,
   since `TaskQueue` doesn't exist until Phase 4.

### 2. Module/file breakdown

| Path | Responsibility |
|---|---|
| `src/shared/ipc-channels.ts` (extended) | Added `auth.*` (10 channels: login/signup/activate/resendActivation/logout/forgotPasswordRequest/forgotPasswordVerify/forgotPasswordReset/changePassword/getSession) |
| `src/shared/types.ts` (extended) | `AuthSession`, `AuthErrorCode` union, `AuthError`, `SettingsSnapshot`, `SettingKey` |
| `src/main/gateway/mock-auth-routes.ts` | Full in-memory `/auth/*` mock: seeded demo account (`sep@congty.vn`/`12345678`/"Nguyễn Huy"), 5-attempt lockout (15 min), activation/reset code TTLs, neutral forgot-password response (EC-26), `devCode` dev-only convenience field so tests can read codes that would arrive by email in production |
| `src/main/gateway/mock-server.ts` (extended) | Routes `/auth/*` to `handleMockAuthRoute`; other stub prefixes (`/wallet`, `/llm/stream`, `/kho`, `/prices`) unchanged from Phase 1 |
| `src/main/gateway/auth-client.ts` | `authClient(baseUrl)` — typed methods for every `/auth/*` route, `GatewayAuthError` class |
| `src/main/services/session-store.ts` | `SessionStore` interface; `createSqliteSessionStore(db, safeStorage)` persists the session via `safeStorage.encryptString` (SPEC.md §10: "Token phiên lưu bằng safeStorage") into the `setting` table; `createInMemorySessionStore()` for tests |
| `src/main/services/auth-service.ts` | `AuthService` — loads persisted session on construction, wraps every `/auth/*` call, throws `GatewayAuthError('not_logged_in', ...)` for `changePassword` with no session, `logout()` always clears local state even if the gateway call fails |
| `src/main/services/settings-service.ts` | `SettingsService` — `get`/`set`/`getAll` against the `setting` table under a `settings.*` key prefix, with E12's defaults |
| `src/main/ipc/guard.ts` | `isFromMainWindow` factored out of `app.ts` for reuse by `auth.ts`/`settings.ts` |
| `src/main/ipc/auth.ts` | `registerAuthIpc` — zod-validated handlers for all 10 auth channels, maps `GatewayAuthError` to `IpcResult`'s error shape |
| `src/main/ipc/settings.ts` | `registerSettingsIpc` — zod-validated get/set over the 4 `SettingKey`s |
| `src/preload/index.ts` (extended) | `window.mazentas.auth.*` / `window.mazentas.settings.*` |
| `src/renderer/store/auth-store.ts` | Zustand store: `session`, `view` (`AuthView` union), `pendingEmail`, `verifiedResetCode`; `setSession` resets `view` to `'login'` whenever session becomes `null` |
| `src/renderer/screens/auth/{AuthLayout,AuthField,validation,error-message}.tsx/.ts` | Shared auth-screen shell/field/validation/error-mapping helpers |
| `src/renderer/screens/auth/{Login,Signup,Activate,ForgotEmail,ForgotCode,ForgotReset}Screen.tsx` | The 6 screens for frames 1.1–1.9 |
| `src/renderer/screens/auth/auth.css` | Ported design classes (`.auth-bg`/`.auth-card`/`.auth-fld`/etc.) onto `tokens.css` variables |
| `src/renderer/screens/settings/SettingsScreen.tsx` | The 5-card E12 12.1 layout |
| `src/renderer/screens/settings/ChangePasswordDialog.tsx` | EC-23 dialog |
| `src/renderer/screens/settings/LogoutConfirmDialog.tsx` | EC-02 stub — `runningTaskCount` prop defaults to 0, Phase 4 wires the real count |
| `src/renderer/screens/settings/settings.css` | Ported design classes (`.card`/`.sw`/`.scrim`/`.dlg` → `.settings-*`) |
| `src/renderer/app/router.tsx` (rewritten) | `session === undefined` → loading; `null` → switches on `view` across the 6 auth screens; present → authenticated `Shell` with a Settings toggle. Resets its own `showSettings` local state when `session` transitions to `null`, during render (not in a `useEffect`, per the `react-hooks/set-state-in-effect` lint rule) — found and fixed this round via the e2e sanity run below. |
| `src/renderer/locales/vi.json` (extended) | Full `auth.*`/`settings.*` namespaces, copy sourced live from the design frames |
| `src/renderer/locales/index.ts` (extended) | `t(key, vars?)` now supports `{placeholder}` interpolation |
| `tests/unit/auth-service.spec.ts` | Login/lockout/signup/activate/forgot-password-cycle/change-password/logout, against the real mock gateway |
| `tests/unit/settings-service.spec.ts` | Defaults, round-trip across reopened DB, independent keys |
| `tests/e2e/helpers/launch-app.ts` | Per-test temp SQLite DB (`MAZENTAS_DB_PATH`) + mock gateway launch helper — fixes cross-test session leakage (see Round 3 fixes below) |
| `tests/e2e/auth-login-signup.spec.ts`, `ec-23-change-password.spec.ts`, `ec-25-26-forgot-password.spec.ts`, `settings.spec.ts` | TC-FLOW-002/003/010, TC-EC-23, TC-EC-25-26 |

### 3. Build order within the phase

1. `ipc-channels.ts`/`types.ts` extensions — contracts first.
2. `mock-auth-routes.ts` → `mock-server.ts` wiring → `auth-client.ts` — a
   working mock before anything calls it.
3. `session-store.ts` → `auth-service.ts`; `settings-service.ts` — services
   before the IPC layer that exposes them.
4. `ipc/guard.ts` → `ipc/auth.ts` / `ipc/settings.ts` → `src/main/index.ts`
   wiring (session store construction, service instantiation, conditional
   `registerAuthIpc`/`registerSettingsIpc` calls) → `preload/index.ts`.
5. `auth-store.ts` → shared auth components (`AuthLayout`/`AuthField`/
   `validation`/`error-message`) → the 6 screens → `auth.css`.
6. `settings.css` → `SettingsScreen.tsx` → the 2 dialogs.
7. `router.tsx` rewrite last, once every screen it renders exists.
8. Unit specs, then e2e specs + the `launch-app.ts` helper.

### 4. Cross-phase dependencies

**Assumes:** Phase 1's DB client, mock-gateway shape, and `ipc-channels.ts`
placeholder namespace.

**Deliberately defers:** `LogoutConfirmDialog`'s real `runningTaskCount` (needs
Phase 4's `TaskQueue`); Settings' folder-picker button is reserved but disabled
(needs Phase 5's `FileService`/native dialog); language field is a single
disabled "Tiếng Việt" option (v1 ships Vietnamese only per §1, no real picker
needed); Settings is rendered as a `main`-slot view via a `onClose` callback
rather than opening in Phase 3/5's future tab-strip system, since no tab system
exists yet for it to open inside (a deliberate simplification, not a design
conflict — noted in `SettingsScreen.tsx`'s own doc comment).

### 5. Design fidelity notes

- Copy for every field, button, error, and hint on both auth frames (1.1–1.9)
  and Settings frames (12.1–12.3) was read directly from the design artifact's
  HTML via `mcp__claude-artifacts__read_file` (not derived from SPEC.md's
  prose), including the exact EC-26 neutral wording ("Nếu `{email}` có tài
  khoản, mã 6 số đã được gửi tới đó...") and EC-23's error text ("Mật khẩu hiện
  tại chưa đúng").
- Password minimum length: design's signup/reset screens show 8 characters —
  used `MIN_PASSWORD_LENGTH = 8` in `validation.ts`, diverging from the old
  `splash.js`'s 6-character minimum (see reuse notes below).
- Settings is exactly the design's 5 cards, no more, no less — explicitly not
  porting the old Pro/Free plan-tab shape.
- `AuthLayout` wraps children in `.auth-bg > .auth-card` only, not an outer
  `<form>` — avoids a nested-`<form>` bug an earlier draft had.

### 6. Reuse notes

**Reused:** the *problem-shape* of `docai/account/config.py`'s
`is_logged_in()`/clear-on-logout pattern — `AuthService`/`session-store.ts`
solve the same problem (persist + check + clear a session) against SQLite +
`safeStorage` instead of `config.json`, since SPEC.md §5/§10 mandate that
storage layer; not a file-level port.

**NOT reused, conflict stated:**
- `docai/account/api_client.py`'s direct-to-Firebase HTTP calls — SPEC.md
  §10's CSP (`connect-src 'self' <gateway-origin>` only) and §3's
  Gateway-only architecture rule out any renderer or main-process code calling
  a third-party auth provider directly. Built `AuthService`/`auth-client.ts`/
  `mock-auth-routes.ts` to route everything through the (mock) Gateway
  instead — this is an architectural rewrite, not a port.
- `electron/renderer/js/strings.js`'s `Settings.TAB_BUSINESS`/`TAB_LIMITS`/
  `PLAN_PRO`/`PLAN_FREE` — conflicts with the design's explicit "Tối thiểu — 5
  mục... Không có gói hay hạn mức ở đây" for E12. Built the flat 5-card layout
  instead.
- `splash.js`'s 6-character password minimum — design's screens imply 8; used
  8.

### 7. Round 3 implementation — what was built, and the e2e sanity-check fixes

All files in the module table above are new or extended this round. Build
commands run and passing: `npm run typecheck` (3 configs, clean), `npm run
lint` (0 warnings), `npm run make` (produced a Windows installer; one
transient `@electron/get` `fetch failed` retry, same known environmental
flakiness as Rounds 1–2).

**Targeted e2e sanity run** (explicitly permitted this round given the large
new, previously-untested surface — not made the default going forward) found
and fixed 3 bugs across 2 passes, then a 3rd bug found in a follow-up pass
after rebuilding:

1. **Stale `view` after logout.** `auth-store.ts`'s `setSession` used to leave
   `view` at whatever it last was (e.g. `'activate'`) when `session` became
   `null`, so the post-logout screen could be wrong. Fixed: `setSession` now
   resets `view` to `'login'` whenever `session` is set to `null`.
2. **Playwright strict-mode `getByLabel` ambiguity.** `getByLabel('Mật khẩu
   mới')` substring-matched both "Mật khẩu mới" and "Nhập lại mật khẩu mới".
   Fixed by adding `{ exact: true }` to every ambiguous `getByLabel('Mật
   khẩu...')` call across the 4 rewritten e2e spec files.
3. **Cross-test SQLite session leakage.** Every e2e launch without an explicit
   `MAZENTAS_DB_PATH` opened the same real `%APPDATA%/Mazentas/mazentas.db`,
   so a session saved by one test's login auto-restored on the next test's
   "fresh" launch (via `AuthService`'s constructor loading any persisted
   session), hanging that test's first `getByLabel('Email')` call. Fixed by
   adding `tests/e2e/helpers/launch-app.ts`, which generates a unique temp
   directory per launch and passes it via `MAZENTAS_DB_PATH`; rewrote all 4
   Phase 2 e2e spec files to use it.
4. **Found in a follow-up pass, after the above 3 took the suite from 2/10 to
   9/10:** `router.tsx`'s `showSettings` local boolean survived the
   logout→login transition (it belongs to `AppRouter`, which never unmounts,
   unlike `SettingsScreen` itself), so logging back in after a logout
   re-opened Settings instead of landing on the home screen, hiding the
   "Mazentas AI Workspace" heading `auth-login-signup.spec.ts` waits for.
   Fixed by resetting `showSettings` to `false` whenever `session` transitions
   to `null`, computed during render (React's "adjusting state when a prop
   changes" pattern) rather than in a `useEffect`, to satisfy the
   `react-hooks/set-state-in-effect` lint rule and avoid an extra
   post-commit render.

**Final e2e sanity result (Peter's own run, not Gwen's official number):**
10/10, after rebuilding via `electron-forge package` and confirming the fresh
bundle timestamp. `npm run typecheck`/`npm run lint` re-confirmed clean after
each fix. Unit tests (`auth-service.spec.ts`, `settings-service.spec.ts`)
were written but deliberately not run by Peter this round — that's Gwen's job.

### 8. Acceptance criteria

- `npm run typecheck` / `npm run lint` / `npm run make` — all green (confirmed
  this round).
- `npm test` (Vitest) — `tests/unit/auth-service.spec.ts`,
  `tests/unit/settings-service.spec.ts` green (not run by Peter — Gwen's job).
- `npm run e2e` (Playwright-Electron) — `tests/e2e/auth-login-signup.spec.ts`,
  `tests/e2e/ec-23-change-password.spec.ts`,
  `tests/e2e/ec-25-26-forgot-password.spec.ts`, `tests/e2e/settings.spec.ts`
  green; Peter's own sanity run confirms 10/10 (not the number of record).
- Test catalog IDs this phase gates on (`docs/test-plan/TEST_CASES.md`):
  TC-UNIT-007–011, TC-FLOW-002/003/010, TC-EC-23, TC-EC-25-26.

---

## Phase 3 — Chat và đội

### 1. Scope recap

From SPEC.md §12 row 3, verbatim fields:

- **Việc chính:** "Thanh bên 3 chế độ, kênh Cả đội, DM, `@`, hồ sơ nhân viên,
  Kho K1–K3."
- **Xong khi:** "Cài được nhân viên từ Kho giả và chat với họ."

Concretely, per the design artifact's `Mazentas - Đội nhân viên AI.dc.html`
(S1–S3, S6) and `Mazentas - Kho nhân viên.dc.html` (K1–K3):

1. Sidebar (E5): a 3-mode segmented switch — Chat (channels + DM list), Thư
   mục (placeholder — Phase 5), Đội (staff roster + "Khám phá Kho" entry
   point) — plus the always-visible "nhắn @Mazen" hire hint and the Settings
   entry point (moved here from Phase 2's router-level stand-in, since the
   sidebar is now real).
2. Home screen (E2/E3): heading, starter suggestion chips (prefill only,
   never auto-send per §6), a composer that turns into the first message in
   the "Cả đội" team channel.
3. Chat screen (E4–E6 / S1–S3): the team channel and every staff DM, message
   list rendering `text`/`system_notice`/`choice` message kinds, `@`-mention
   autocomplete in the composer, an attach button reserved-but-disabled
   (Phase 5 owns the real file-attach-to-editor flow).
4. Staff profile panel (S3): right-side aside inside a DM — Trường (provider
   chip), Thầy chuyên môn, Lương (deferred to Phase 6 — see reuse notes),
   Tháng này (usage vs. monthly limit), Dữ liệu gửi tới, Quyền, Sổ tay
   (notebook), each paired with a "Thật ra là gì?" glossary tooltip (S6).
5. Kho K1–K3: browse/search the catalog, open a detail page, confirm-install
   with an editable "Tên trong đội" field, toast + "Nhắn {name}" link
   (EC-17's "Đã trong đội · Mở chat" short-circuit when already installed).
6. `@`-mention routing: DM always replies; team-channel `@Name` match routes
   to that staff; team-channel `@token` with no match triggers Mazen's
   Kho-suggestion fallback (EC-09/EC-11); plain team message with no mention
   gets no reply. All of this is a documented **stub** for Phase 4's real
   `AgentRuntime` — see reuse notes.

### 2. Module/file breakdown

| Path | Responsibility |
|---|---|
| `src/shared/types.ts` (extended) | `Provider`, `StaffStatus`, `StaffSummary`, `NotebookEntryDto`, `StaffProfile`, `ChannelKind`, `ChannelSummary`, `MessageAuthor`, `MessageKind`, `TextMessageBody`, `SystemNoticeMessageBody`, `ChoiceMessageBody`, `MessageBody`, `ChatMessage`, `SendMessageResult`, `KhoPackageSummary`, `KhoInstallResult` |
| `src/shared/ipc-channels.ts` (extended) | Added `kho.getDetail` (the other `chat.*`/`team.*`/`kho.*` channel names were already reserved placeholders from Phase 1) |
| `src/main/gateway/mock-kho-routes.ts` | In-memory `/kho`, `/kho/:id` — 5-entry catalog (Hằng/Minh/Ngân/Khoa/Quang) read verbatim from the design's K1/S1 text |
| `src/main/gateway/kho-client.ts` | `khoClient(baseUrl)` — typed `list()`/`detail(id)`, `GatewayKhoError` |
| `src/main/gateway/mock-server.ts` (extended) | Routes `/kho*` to `handleMockKhoRoute` before the generic `STUBBED_ROUTES` 501 fallthrough |
| `src/main/services/team-service.ts` | `TeamService` — `ensureSeedData()` (Mazen + team channel + one DM per staff, idempotent), `list`/`getById`/`getProfile`/`getOrCreateDmChannel`/`getTeamChannelId`; exports `MAZEN_STAFF_ID`/`TEAM_CHANNEL_ID` |
| `src/main/services/kho-service.ts` | `KhoService` — `list`/`detail` (cross-references local `staff.khoPackageId`), `install` (EC-17 short-circuit, else new `staff` row + DM channel + `system_notice` in the team channel, `$5/tháng` default limit) |
| `src/main/services/chat-service.ts` | `ChatService` — `listChannels`/`listMessages`/`send`; `send`'s reply synthesis is the documented Phase 4 stub |
| `src/main/ipc/team.ts`, `kho.ts`, `chat.ts` | `registerTeamIpc`/`registerKhoIpc`/`registerChatIpc` — same zod-tuple + `isFromMainWindow` guard pattern as Phase 1/2's handlers |
| `src/main/index.ts` (extended) | Instantiates `TeamService`/`KhoService`/`ChatService` (calling `ensureSeedData()` immediately) and registers the 3 new IPC modules |
| `src/preload/index.ts`, `src/renderer/types/global.d.ts` (extended) | `window.mazentas.{chat,team,kho}.*` |
| `src/renderer/data/providers.ts` | `PROVIDER_COLORS`/`PROVIDER_LABELS` — abbreviation-only per §2, `GL`'s color flagged as an inferred placeholder (no design frame shows it) |
| `src/renderer/components/Avatar.tsx`, `ProviderChip.tsx`, `GlossaryTooltip.tsx` + `components.css` | Shared avatar (+"AI" badge)/provider-chip/glossary-popover, used by Sidebar/ChatScreen/StaffProfilePanel/Kho screens alike |
| `src/renderer/components/Sidebar.tsx` + `sidebar.css` | The 3-mode rail |
| `src/renderer/store/workspace-store.ts` | Zustand: `sidebarMode`, `activeChannelId`, `khoOpen` + `setSidebarMode`/`openChannel`/`openKho`/`closeKho` |
| `src/renderer/screens/home/HomeScreen.tsx` + `home.css` | E2/E3 |
| `src/renderer/screens/chat/ChatScreen.tsx`, `StaffProfilePanel.tsx` + `chat.css` | E4–E6 / S1–S3 |
| `src/renderer/screens/kho/KhoScreen.tsx`, `KhoDetailScreen.tsx`, `KhoInstallDialog.tsx`, `KhoFlow.tsx` + `kho.css` | K1/K2/K3 + the orchestrating container |
| `src/renderer/app/WorkspaceScreen.tsx` | New authenticated-branch screen tying Sidebar/Home/Chat/Kho/Settings together via a `refreshToken` bump pattern; replaces Phase 2's placeholder |
| `src/renderer/app/router.tsx` (rewritten) | Authenticated branch now just `return <WorkspaceScreen />` — its own `showSettings`/`refreshToken` state lives in `WorkspaceScreen`, which remounts fresh every logout→login cycle, so the Phase 2 `prevSession`-diffing workaround for stale `showSettings` is no longer needed and was removed |
| `src/renderer/locales/vi.json` (extended) | `sidebar.*`/`home.*`/`chat.*`/`team.*`/`kho.*`/`glossary.*` namespaces, `glossary.entries` (18-row table from S6, verbatim) |
| `src/renderer/locales/index.ts` (extended) | `LocaleTree` widened to allow array leaves; `getGlossaryEntries()` added |
| `tests/unit/chat-service.spec.ts`, `kho-service.spec.ts`, `ipc-contract-phase3.spec.ts` | TC-UNIT-012–015, TC-SEC-004 extended to the 3 new handler modules |
| `tests/e2e/helpers/login.ts` | `loginAsSeedAccount(page)` — new shared helper, not an edit to `launch-app.ts` |
| `tests/e2e/home-newtab.spec.ts`, `sidebar-modes.spec.ts`, `team-kho.spec.ts`, `chat-attach.spec.ts`, `ec-09-11-mention-fallback.spec.ts`, `ec-17-already-in-team.spec.ts` | TC-FLOW-004/006/012/013/016/017, TC-EC-09-11, TC-EC-17 |

### 3. Build order within the phase

1. `src/shared/types.ts`/`ipc-channels.ts` extensions — contracts first.
2. `mock-kho-routes.ts` → `mock-server.ts` wiring → `kho-client.ts`.
3. `team-service.ts` → `kho-service.ts` → `chat-service.ts` (each depends on
   the previous: Kho installs need `TeamService`, chat's fallback needs
   `KhoService`).
4. `ipc/team.ts`/`kho.ts`/`chat.ts` → `src/main/index.ts` wiring → preload →
   `global.d.ts`.
5. `data/providers.ts` → `components/{Avatar,ProviderChip,GlossaryTooltip}`
   + `components.css` — shared renderer primitives before any screen uses
   them.
6. `store/workspace-store.ts` → `components/Sidebar.tsx` + `sidebar.css`.
7. `screens/home/HomeScreen.tsx` → `screens/chat/{ChatScreen,
   StaffProfilePanel}.tsx` → `screens/kho/{KhoScreen,KhoDetailScreen,
   KhoInstallDialog,KhoFlow}.tsx` — home before chat before Kho, since Kho's
   install flow is reached both from chat (suggestion cards) and from the
   sidebar's Đội mode.
8. `app/WorkspaceScreen.tsx` → `app/router.tsx` rewrite last, once every
   screen it renders exists.
9. `vi.json`/`locales/index.ts` extensions alongside each screen as its copy
   is needed (not a separate pass — done incrementally per screen, same as
   Phase 2).
10. Tests last: 3 new unit specs, then 6 new e2e specs + the `login.ts`
    helper.

### 4. Cross-phase dependencies

**Assumes:** Phase 1's full 15-table schema (no migration needed this
phase), Phase 1/2's IPC-handler/zod/guard pattern, Phase 2's `launchApp()`
e2e helper and `Shell.tsx`'s sidebar/main slots.

**Deliberately defers, naming the exact phase that owns it:**
- `ChatService.send()`'s real agent output, cost estimation, task creation,
  file side effects, and the `@`-mention matching's real NLU (today it's
  exact-display-name-substring only) — all Phase 4 (`AgentRuntime`/
  `TaskQueue`). Phase 4 should expect to rewrite `send()`'s internals; the
  `SendMessageResult`/`ChatMessage` *shape* is meant to survive that
  rewrite unchanged.
- `task_card`/`review_card` message kinds — typed in `MessageBody`/
  `MessageKind` already but never constructed this phase; Phase 4 (task
  cards) and Phase 5 (review cards on file changes) own rendering them for
  real in `ChatScreen.tsx`.
- Exact `$/token` "Lương" price display in `StaffProfilePanel.tsx` — Phase
  6's `src/shared/prices.ts`.
- The chat composer's attach button — reserved, disabled, with a
  Phase-5-deferred note; real file-attach-to-editor-tab behavior needs
  Phase 5's `FileService`/editor tabs to exist first.
- The Thư mục sidebar mode — a placeholder string only; Phase 5's real
  folder tree/`FileService` fills it in.
- `usage`/`notebook` population from real agent activity (today both are
  always empty/zero since nothing writes to them yet) — Phase 4.

### 5. Design fidelity notes

- Every piece of copy (sidebar labels, home starters, chat placeholders,
  profile-panel labels, Kho catalog text, the full glossary table) was read
  live from the design artifact via `mcp__claude-artifacts__read_file`, not
  derived from SPEC.md's prose. The Đội file (909KB/150KB, one dense line)
  needed a `sed`-reformatted scratchpad copy (newlines inserted before
  `<section>`/`<div>` tags) before it was navigable with line-based
  `Read`/`Grep` calls.
- **Sidebar-mode vs. main-pane split (a design-reading decision, not a
  spec/design conflict requiring escalation — stated here per this
  project's own convention of flagging every such call):** design frames
  S1–S3 all show the "Đội" `.seg` button visually selected while the main
  pane still shows the "Cả đội" chat screenshot. Read literally, this only
  makes sense if the sidebar's 3 modes change the **left rail's own list**
  (channels vs. roster vs. folder placeholder) and never the main pane,
  which keeps showing whichever channel/Home/Kho view was already open.
  Cross-checked against the same file's own "Đã bỏ" (dropped) list, which
  states the team-diagram/Kanban/separate Ví·Sổ tay pages were all merged
  into the S3 profile panel — confirming there never was a separate
  `/team` main screen for the mode switch to reveal. `workspace-store.ts`'s
  doc comment carries this reasoning in the code itself.
- Kho is reached from the Đội rail's "Khám phá Kho" button (and from
  Home's matching starter chip), rendered as the main pane's content via
  `KhoFlow` — not a 4th sidebar mode, since SPEC.md §6 lists exactly 3.
- Avatars are plain initials-in-a-colored-box with a small "AI" corner
  badge, not the design's illustrated cartoon faces — SPEC.md §6's "không
  giả cảm xúc" (never simulate emotion) rule is read as outranking the
  mockup's illustrated-face style, since an illustrated face is itself a
  simulated expression; the badge is literal text "AI", never an icon that
  could be mistaken for a human avatar.
- Staff profile panel shows Trường/Thầy chuyên môn/Tháng này (usage vs.
  limit)/Dữ liệu gửi tới/Quyền/Sổ tay — all real, already-existing columns
  — but not an exact $/token "Lương" figure (see cross-phase dependencies).
- **Still unresolved, carried from Phase 1, untouched this phase:**
  AI-panel-width 340px (SPEC.md §2) vs. 380px (design's raw CSS)
  discrepancy. No Phase 3 screen uses the AI panel slot yet (Phase 4/5's
  job), so this phase doesn't need to pick a number, but it still needs a
  decision before whichever phase does.

### 6. Reuse notes

**Reused:**
- Design copy/data: the 5-entry Kho catalog (ids, display names, roles,
  providers, descriptions, ratings, prices) and the 18-row glossary table —
  both read verbatim from the design, not invented.
- Phase 1's schema (`staff`/`channel`/`message`/`notebook`/`usage` tables
  already existed; zero migration needed this phase).
- Phase 1/2's IPC pattern (zod `tuple()` schemas, `isFromMainWindow` guard,
  `IpcResult` envelope, `getLogger` event-code-only logging) applied
  unchanged to `ipc/{team,kho,chat}.ts`.
- Phase 2's `tests/e2e/helpers/launch-app.ts` (unchanged) — only a new
  sibling `login.ts` helper was added.

**NOT reused, conflict stated:**
- `docai/`/`electron/`'s single-assistant chat model has no concept of
  multiple staff, channels, DMs, or an installable marketplace at all — the
  old app talked to exactly one fixed assistant. There was nothing filelevel
  to port for `TeamService`/`KhoService`/`ChatService`; this is fresh work
  driven entirely by SPEC.md §5/§7 and the design's Đội/Kho frames, not a
  conflict so much as simply no prior equivalent existing.
- `electron/renderer/js/strings.js`'s `Sidebar.TAB_FILE`/`TAB_FOLDER` (a
  2-mode file/folder sidebar) conflicts with SPEC.md §6/design's 3-mode
  Chat/Thư mục/Đội sidebar — not reused, per Phase 1's own already-flagged
  note that this old string set describes a different product shape.

### 7. Round 4 implementation — what was built, and the sanity-pass fixes

Every path in §2's module table above is new or extended this round. Build
commands run and passing: `npm run typecheck` (3 configs, clean), `npm run
lint` (0 warnings), `npm run make` (produced a Windows installer twice; one
transient `@electron/get` `fetch failed` retry on the first of the two runs,
same known environmental flakiness as every prior round — the second run
had none).

**Peter's own sanity run** (not Gwen's official number, explicitly stated as
such — permitted given the large new surface, same as Round 3's practice):

- `npm test` — **64/65**. All 21 net-new Phase 3 tests pass
  (`chat-service.spec.ts`, `kho-service.spec.ts`,
  `ipc-contract-phase3.spec.ts`). The 1 failure is the **pre-existing**
  `tests/unit/mock-gateway.spec.ts` (Phase 1, untouched by this round): its
  "every other Gateway route still answers 501" list includes `/kho`, which
  Phase 3 correctly turns into a real 200 route per this phase's own "Xong
  khi" criterion — the assertion is simply stale now, not a bug Phase 3
  introduced. Per the hard rule ("never edit an existing test file"), this
  was **not** fixed by Peter — flagged here for Gwen, who may correct it
  (drop `/kho` from that file's still-unimplemented-routes list) under her
  own "correcting a genuinely wrong test" exception, or add a new file that
  supersedes the stale assertion.
- `npm run e2e`, run twice from a clean rebuild (`rm -rf .vite out && npm
  run package`) — **21/21 (100%) both times, no flakiness**: the 10
  Phase 1/2 specs (unchanged) + 11 new (`home-newtab.spec.ts` ×2,
  `sidebar-modes.spec.ts` ×1, `team-kho.spec.ts` ×3, `chat-attach.spec.ts`
  ×3, `ec-09-11-mention-fallback.spec.ts` ×1, `ec-17-already-in-team.spec.ts`
  ×1).

**Two real bugs found and fixed during this sanity pass** (not deferred,
fixed in the same round they were found):

1. `ChatScreen.tsx`'s Kho-suggestion install handler originally called
   `openChannel(result.data.staff.id)` — treating the newly-installed
   **staff id** as if it were a **channel id**. They are different UUIDs:
   `TeamService.getOrCreateDmChannel()` mints its own id for the DM
   channel, separate from `staff.id`. Fixed by adding an `onOpenStaffDm`
   prop to `ChatScreen`, wired at `WorkspaceScreen` to the same
   staffId→DM-channel-id resolver `KhoFlow`'s `onOpenChat` already used, so
   there is exactly one place that does this lookup, not two divergent
   ones.
2. `workspace-store.ts`'s `openKho()` originally only set `khoOpen: true`,
   leaving `sidebarMode` wherever it already was. Since Home's "Khám phá
   Kho nhân viên" starter calls `openKho()` while `sidebarMode` is still
   `'chat'`, and `WorkspaceScreen`'s main-pane branch only renders `KhoFlow`
   when `sidebarMode === 'team' && khoOpen`, clicking that starter silently
   did nothing. Fixed by having `openKho()` set both fields together.

Also fixed two e2e test-authoring mistakes (in my own new spec files, not
existing ones): `sidebar-modes.spec.ts`/`team-kho.spec.ts` originally used
`page.getByRole('button', { name: 'Khám phá Kho' })`, which Playwright's
strict mode rejected as ambiguous once both the sidebar's own button and
Home's longer-named starter chip ("Khám phá Kho nhân viên") were on the
page at once — scoped both to `.mz-sidebar-explore-kho` instead.

### 8. Acceptance criteria

- `npm run typecheck` / `npm run lint` / `npm run make` — all green
  (confirmed this round, `make` run twice).
- `npm test` (Vitest) — `tests/unit/chat-service.spec.ts`,
  `tests/unit/kho-service.spec.ts`, `tests/unit/ipc-contract-phase3.spec.ts`
  green (Peter's sanity run: 64/65, the 1 failure being the pre-existing,
  now-stale `mock-gateway.spec.ts` assertion flagged above — not run as the
  official number).
- `npm run e2e` (Playwright-Electron) — `tests/e2e/home-newtab.spec.ts`,
  `tests/e2e/sidebar-modes.spec.ts`, `tests/e2e/team-kho.spec.ts`,
  `tests/e2e/chat-attach.spec.ts`,
  `tests/e2e/ec-09-11-mention-fallback.spec.ts`,
  `tests/e2e/ec-17-already-in-team.spec.ts` green; Peter's own sanity run
  confirms 21/21 twice (not the number of record).
- Test catalog IDs this phase gates on (`docs/test-plan/TEST_CASES.md`):
  TC-UNIT-012–015, TC-FLOW-004–006/012/013/016/017, TC-EC-09-11, TC-EC-17.

## Phase 4 — Agent

### 1. Scope recap

From SPEC.md §12 row 4, verbatim fields:

- **Việc chính:** "AgentRuntime, Mazen chia việc cho nhân viên, công cụ mục
  7, stream SSE, TaskQueue, FileLock."
- **Xong khi:** "Giao một việc Excel, nhận kết quả vào khay duyệt."

Concretely, per §3 (architecture), §7 (agent/tool contract), §8 (wallet/
pricing), §9 (edge-case/general rules), and the design artifact's E7/E8
review-card frames (`DocAI UI v4 - Electron.dc.html`):

1. `AgentRuntime` — the orchestrator wired underneath (not instead of)
   Phase 3's `ChatService.send()`: on a boss message with at least one
   resolvable assignee, it asks `deputy.ts` to plan, checks the wallet
   *before* creating any task row, runs each assignment through
   `TaskQueue`/`FileLock`, and posts exactly one `review_card` chat message
   once every assignment in that plan has settled.
2. `deputy.ts` (Mazen's planning step) — turns `@mentions` (team channel) or
   the DM's own staff id into one or more `PlannedAssignment`s, estimates
   each one's cost via §8's formula, multi-mention messages get a Mazen
   coordination parent `task` row (status `done`, pure bookkeeping, never a
   chat message of its own) with real children `parentTaskId`-linked to it,
   and — EC-05/TC-UNIT-021 — the *whole* plan is checked against the wallet
   balance before a single `task` row is written; insufficient funds means
   zero rows written, not a created-then-cancelled task.
3. `staff.ts` — the one `/llm/stream` round trip a task's assigned staff
   makes, dispatching whatever tool calls come back through `tools.ts`
   (server-side-enforced, per TC-UNIT-016 — see tools.ts below) and landing
   on `needs_review` (a file was touched), `done` (pure narration, no file),
   or `stopped` (§7's provider-failure case — self-reported, §9 general rule
   5, never Mazen speaking for the staff's own failure).
4. `tools.ts` — dispatches `read_file`/`search_docs`/`propose_edit`/
   `create_file` for real (checked against `grantedFileIds`, a set computed
   at planning time from `task_input` rows — *never* trusting whatever file
   id the mocked model "asked for"); `ask_boss`/`remember` are recognized
   but routed back to `AgentRuntime` itself (not modeled by the current
   Phase 4 mock script, since nothing in this phase's own "Xong khi"
   exercises them — flagged as unimplemented below, not silently dropped).
5. `queue/{TaskQueue,FileLock}` — `FileLock` queues same-file tasks strictly
   in enqueue order and never auto-releases a stale lock (§9 general rule
   4/EC-34 — `checkStalled()` only *reports*, a human/Mazen decision, not an
   automatic unlock); `TaskQueue` wraps a `run()` closure with acquire/
   release (release happens even if `run()` throws) and lets different-file
   tasks interleave freely.
6. `crash-recovery.ts` — scans for tasks left `running` from a previous
   process lifetime on startup and flips them to `stopped` with a note, per
   §9 general rule 2 ("never lose completed work, never silently retry").
7. Gateway `/llm/stream` (`mock-llm-routes.ts`) — the one real SSE route
   this phase lights up for real (`data: <json>\n\n`), replacing the
   previous `STUBBED_ROUTES` 501 fallthrough for this path only; scripted to
   decide `propose_edit` vs. `create_file` by reading the same `(file_id:
   ...)` marker a real model would see in its own conversation, plus a
   `simulate_error` test-only field (same convention as Phase 2's
   `devCode`) for EC-12-style provider-failure tests.
8. `ReviewCard.tsx` (design E7/E8) — "Hai nút duy nhất trên kết quả" (§6):
   Duyệt/Yêu cầu sửa show only on a row whose *live* status (re-fetched via
   `task.get`, not the chat message's own frozen snapshot) is
   `needs_review`; "Yêu cầu sửa" navigates to that staff's own DM with a
   prefilled revision-request line (design's own copy pattern, not
   invented).
9. EC-05's wallet-insufficient `choice` message — "Nạp tiền ↗" (reserved/
   disabled, Phase 6's real top-up flow) / "Để sau", same deferral shape
   Phase 2 used for Settings' folder picker.

### 2. Module/file breakdown

| Path | Responsibility |
|---|---|
| `src/shared/prices.ts` | §8's 12-row price table, `calculateCostMicro(tokensIn, tokensOut, provider, tier)`, `estimateTokensForText(text)` |
| `src/shared/types.ts` (extended) | `TaskStatus`, `TaskSummary`, `ReviewTaskEntry`, `ReviewCardMessageBody`, `WalletInsufficientChoiceBody` (a standalone `MessageBody` union member — see §5/reuse notes for why it's *not* unioned into `ChoiceMessageBody`), `choiceKind` added (optional, additive) to the existing `ChoiceMessageBody` |
| `src/shared/ipc-channels.ts` (extended) | `chat.onMessage` documented as a real main→renderer push channel (not just reserved); `task: {get, approve}` |
| `src/main/agents/mention-parser.ts` | `parseMentionTokens(text)` — extracted from `chat-service.ts`'s private copy, shared with `deputy.ts` |
| `src/main/agents/deputy.ts` | `planTasks()` — Mazen's planning step; `resolveExistingFileTarget()` (the one filename-token mechanism Phase 4 has for "same file" without an attach-picker); `resolveAssigneeIds()` |
| `src/main/agents/staff.ts` | `runStaffTask()` — the one-round `/llm/stream` call + tool dispatch + final-status decision for a single task |
| `src/main/agents/tools.ts` | `executeTool()` (server-side-enforced permission check), `ensureDefaultFolder()`, `rememberNote()`/`forgetNote()` |
| `src/main/agents/prompts/mazen.ts`, `prompts/staff.ts` | System/user-message text builders — `buildTaskUserMessage()`'s `(file_id: ...)` marker is what lets the mock Gateway decide `propose_edit` vs. `create_file` from the same text a real model would see |
| `src/main/agents/agent-runtime.ts` | `AgentRuntime` — ties `deputy`/`staff`/`queue` together; `handleBossMessage()`, private `runOneAssignment()` |
| `src/main/queue/file-lock.ts` | `FileLock` — `acquire`/`release`/`queueLength`/`holder`/`checkStalled()`, injectable clock for stale-lock tests |
| `src/main/queue/task-queue.ts` | `TaskQueue` — `enqueue()` wraps a `run()` closure with the matching `FileLock` acquire/release |
| `src/main/queue/crash-recovery.ts` | `recoverFromCrash(db)` — flips any `running` task found at startup to `stopped` |
| `src/main/services/wallet-service.ts` | `WalletService` — `getBalanceMicro()`/`debit()` |
| `src/main/services/task-service.ts` | `TaskService` — `get()`/`approve()` (the one place Phase 4 writes a `file_version`-level bookkeeping row on approval — real `node:fs` bytes stay Phase 5's job), `grantedFileIdsFor()` |
| `src/main/gateway/llm-types.ts` | `LlmStreamRequest`/`LlmStreamEvent` — the `/llm/stream` contract types |
| `src/main/gateway/mock-llm-routes.ts` | `handleMockLlmRoute()` — the real scripted SSE route; `deriveFileName()` |
| `src/main/gateway/mock-server.ts` (extended) | Routes `POST /llm/stream` to `handleMockLlmRoute` |
| `src/main/gateway/client.ts` (extended) | `GatewayClient.streamLlm()` |
| `src/main/services/chat-service.ts` (extended) | Optional 4th constructor arg `agentRuntime?`; `setImmediate`-deferred fire-and-forget call to it at the end of `send()` — see §4/reuse notes for why this is additive, not a rewrite |
| `src/main/ipc/task.ts` | `registerTaskIpc()` — `task.get`/`task.approve`, same zod-tuple + `isFromMainWindow` guard pattern as every prior phase's handlers |
| `src/main/index.ts` (extended) | Wires `WalletService`/`TaskService`/`AgentRuntime`/`recoverFromCrash()`/`registerTaskIpc`; passes `agentRuntime` into `ChatService` |
| `src/preload/index.ts`, `src/renderer/types/global.d.ts` (extended) | `chat.onMessage()` subscription method; `task: {get, approve}` |
| `src/renderer/screens/chat/ReviewCard.tsx` | The review-card component — `statusTag()`, Duyệt/Yêu cầu sửa gated on *live* status |
| `src/renderer/screens/chat/ChatScreen.tsx` (extended) | `liveStatus` state + `refreshLiveStatus()`, push-subscription effect (`chat.onMessage`), prefill-application (React's own "adjusting state when a prop changes" render-phase pattern — see §7 below for why not a ref/effect), `isKhoChoiceBody`/`isWalletChoiceBody`/`isReviewCardBody` guards, `handleApprove()`, new render branches for the wallet-choice and `review_card` message kinds |
| `src/renderer/app/WorkspaceScreen.tsx` (extended) | `pendingPrefill` state, `requestRevision()` |
| `src/renderer/screens/chat/chat.css` (extended) | `.mz-review-card`/`.mz-review-rows`/`.mz-review-row*` |
| `src/renderer/locales/vi.json` (extended) | `review.*` namespace (12 keys) |
| `tests/unit/cost-calculation.spec.ts`, `file-lock.spec.ts`, `task-queue.spec.ts`, `agent-runtime.spec.ts`, `ipc-contract-phase4.spec.ts` | TC-UNIT-016–021, TC-SEC-004 extended to `ipc/task.ts` |
| `tests/e2e/review-card.spec.ts`, `ec-10-filelock-queue.spec.ts` | TC-FLOW-007, TC-EC-10 |

### 3. Build order within the phase

1. `shared/prices.ts` → `shared/types.ts`/`ipc-channels.ts` extensions —
   contracts first.
2. `agents/mention-parser.ts` (extracted) → `queue/file-lock.ts` →
   `queue/task-queue.ts` (TaskQueue depends on FileLock) →
   `queue/crash-recovery.ts`.
3. `gateway/llm-types.ts` → `gateway/mock-llm-routes.ts` → `mock-server.ts`
   wiring → `gateway/client.ts`'s `streamLlm()`.
4. `services/wallet-service.ts` → `services/task-service.ts`.
5. `agents/prompts/{mazen,staff}.ts` → `agents/tools.ts` → `agents/deputy.ts`
   (needs `WalletService`) → `agents/staff.ts` (needs `tools.ts`/prompts) →
   `agents/agent-runtime.ts` (needs all of the above + `TaskQueue`).
6. `services/chat-service.ts` extension (optional 4th arg) →
   `ipc/task.ts` → `main/index.ts` wiring → preload → `global.d.ts`.
7. `renderer/screens/chat/ReviewCard.tsx` → `ChatScreen.tsx` extension →
   `WorkspaceScreen.tsx` extension → `chat.css`/`vi.json` additions.
8. Tests last: 5 new unit specs, then 2 new e2e specs.

### 4. Cross-phase dependencies

**Assumes:** Phase 1's full 15-table schema (`task`/`task_input`/`file`/
`change_set`/`usage`/`notebook`/`folder` — no migration needed this phase),
Phase 1-3's IPC/zod/guard pattern, Phase 3's `mention-parser` logic (now
shared rather than duplicated) and `ChatService`'s own synchronous contract
(kept byte-for-byte unchanged, not rewritten — see reuse notes).

**Deliberately defers, naming the exact phase that owns it:**
- Real `node:fs` I/O for `create_file`/`propose_edit`/`TaskService.approve()`
  — this phase only ever writes `file`/`change_set` bookkeeping rows with
  logical paths under one always-"Documents" default folder; actually
  reading/writing bytes on disk, and tying that to Settings' (currently
  disabled) real folder picker, is Phase 5's `FileService`.
- The real wallet top-up flow (`shell.openExternal`, a real balance top-up)
  — EC-05's "Nạp tiền ↗" button is reserved/disabled this phase, same
  deferral shape Phase 2 used for Settings' folder picker; Phase 6 owns it.
- `ask_boss`/`remember` tool calls — recognized by `staff.ts`'s event
  handler (explicitly not dispatched to `tools.ts`, which would return a
  `wrong_dispatcher` error) but never actually triggered by anything in
  this phase's own mock script or test suite; **genuinely unimplemented**,
  not just untested — flagged explicitly here and in the final report, not
  silently left for a reader to discover. Whichever of Phase 6/7 needs a
  "sổ tay"/"hỏi sếp" UI flow should build `AgentRuntime`'s own dispatch for
  these two tool names as part of that phase, not assume Phase 4 already
  did it.
- A real multi-round tool-use loop — this phase's mock Gateway always
  resolves a task in exactly one `/llm/stream` round; `staff.ts`'s own doc
  comment states this explicitly and that nothing in SPEC.md's own Phase 4
  "Xong khi" requires more than one round against a scripted mock.
- EC-34's "lock quá 10 phút" human-facing notice/override UI — `FileLock`'s
  `checkStalled()` exists and is unit-tested, but nothing calls it on a
  timer yet, and there's no UI surfacing a stuck lock to the boss; likely
  Phase 7 (edge cases) or wherever §9 general rule 4's full behavior is
  finished.
- `crash-recovery.ts`'s `recoverFromCrash()` is wired at `main/index.ts`
  startup but has no dedicated e2e proof (it would need killing the process
  mid-task and relaunching, which Playwright-Electron doesn't easily do) —
  only unit-level coverage of the underlying DB-state transition exists via
  its own logic; flagged, not hidden.

### 5. Design fidelity notes

- **"Khay duyệt" (review tray) is satisfied by the inline-chat
  `ReviewCard`, not a dedicated separate screen** — confirmed by reading
  the design artifact's own text: "khay" never refers to a review-tray
  screen anywhere in the frames read for this phase, only to the OS-level
  system tray (a different concept, EC-35/42's territory). Design frames
  E7/E8 both show the review UI as a card *inside* the chat transcript,
  which is exactly what `ReviewCard.tsx` builds. This is a design-reading
  conclusion stated here per this project's convention of flagging every
  such call, not a spec/design conflict requiring escalation — SPEC.md's
  own "Xong khi" phrase ("khay duyệt") and the design's actual frames agree
  once "khay" is read as "the place results land for the boss to approve,"
  not literally a tray widget.
- "Hai nút duy nhất trên kết quả" (§6) is enforced exactly as literally
  written: `ReviewCard.tsx` renders Duyệt/Yêu cầu sửa only when a row's
  *live* status is `needs_review` — every other status renders a plain,
  button-less tag.
- "Yêu cầu sửa" navigates straight to the assignee's own DM with a
  prefilled line (`review.requestRevisionPrefill`) — matches the design's
  own pattern of routing a correction request to the person who did the
  work, not back through Mazen.
- No spec/design conflict was found for anything this phase actually
  built. The three items in §4 above (real file I/O, wallet top-up,
  `ask_boss`/`remember`) are explicit, stated **scope boundaries** this
  phase deliberately didn't reach — not places where SPEC.md and the
  design disagreed with each other.
- **Still unresolved, carried from Phase 1, untouched this phase:**
  AI-panel-width 340px (SPEC.md §2) vs. 380px (design's raw CSS)
  discrepancy. No Phase 4 screen uses the AI panel slot (it's not a chat
  transcript element), so this phase still doesn't need to pick a number.

### 6. Reuse notes

**Reused:**
- Phase 1's full 15-table schema — `task`/`task_input`/`file`/`change_set`/
  `usage`/`notebook`/`folder` all already existed with the exact shape this
  phase needed; zero migration generated this phase.
- Phase 3's `@Name` mention-parsing regex — previously private to
  `chat-service.ts`, extracted into `agents/mention-parser.ts` so
  `deputy.ts` doesn't duplicate it; same behavior, not a rewrite.
- Phase 1-3's IPC pattern (zod `tuple()` schemas, `isFromMainWindow` guard,
  `IpcResult` envelope, `getLogger` event-code-only logging) applied
  unchanged to `ipc/task.ts`.
- Phase 3's `ChatService.send()` — kept **byte-for-byte unchanged** in its
  synchronous ack-reply/`SendMessageResult` contract (exactly what that
  file's own Phase 3 doc comment told Phase 4 to expect), rather than
  rewritten: a new *optional* 4th constructor parameter defaulting to
  `undefined` means every 3-arg call site (including
  `tests/unit/chat-service.spec.ts`, untouched) never triggers the new
  code path; when present, the real agent call is deferred via
  `setImmediate` (a macrotask), deliberately chosen over a plain
  `void asyncFn()` specifically so none of `AgentRuntime`'s own synchronous
  DB writes can race `chat-service.spec.ts`'s synchronous post-`send()`
  assertions in the same tick.

**NOT reused, conflict stated:** none this phase — `docai/`/`electron/`
have no prior equivalent of an agent runtime, tool-permission layer, task
queue, or wallet at all (the old app was a single fixed assistant with
direct Firebase/API calls, no multi-step tool loop); there was nothing
filelevel to port or to conflict with. The one thing Phase 4 *did* have to
correct was its **own** same-round work, not old code: an initial draft
made `ChoiceMessageBody` a discriminated union with the new
`WalletInsufficientChoiceBody`, which broke `tests/unit/chat-service.spec.ts`'s
existing `as ChoiceMessageBody` cast + direct `.khoSuggestions` access (a
file this phase may not edit). Fixed by reverting `ChoiceMessageBody` to
its original single Phase-3 shape (now also carrying an optional, additive
`choiceKind: 'kho_suggestion'` discriminant) and adding
`WalletInsufficientChoiceBody` as its own independent member of the
top-level `MessageBody` union instead — both types' doc comments in
`src/shared/types.ts` carry this reasoning so a future phase doesn't
accidentally re-merge them.

### 7. Round 5 implementation — what was built, and the sanity-pass numbers

Every path in §2's module table above is new or extended this round. Build
commands run and passing: `npm run typecheck` (3 configs, clean), `npm run
lint` (0 warnings, `eslint . --max-warnings 0`).

**A self-found-and-fixed typecheck regression, before any test run:**
making `ChoiceMessageBody` a union with `WalletInsufficientChoiceBody`
broke `tests/unit/chat-service.spec.ts`'s compile (`TS2339: Property
'khoSuggestions' does not exist on type 'ChoiceMessageBody'` — a property
access on a union isn't valid unless every member has that property). Fixed
per §6 above (revert the union, make the two types independent `MessageBody`
siblings) — caught and fixed by Peter's own `npm run typecheck` before
handoff, not a Gwen-flagged regression (Gwen has not run Round 5 yet), so
this is not a "fix-first round" in the loop-log sense.

**Peter's own sanity run** (not Gwen's official number, explicitly stated
as such — permitted given the large new surface, same practice as Rounds
3-4):

- `npm test` — **104/104 (100%)**. All 65 Round 1-4 tests pass unchanged;
  39 net-new: `cost-calculation.spec.ts` (15 — 12 price-table rows ×
  `it.each` + 3 standalone), `file-lock.spec.ts` (5), `task-queue.spec.ts`
  (4), `agent-runtime.spec.ts` (7 — TC-UNIT-016 ×2, TC-UNIT-017 ×3,
  TC-UNIT-021 ×1, the happy-path integration test ×1), `ipc-contract-
  phase4.spec.ts` (8).
- `npm run package`, then `npm run e2e` — **29/29 (100%)**: the 25
  Round 1-4 specs unchanged + 4 new (`review-card.spec.ts` ×3,
  `ec-10-filelock-queue.spec.ts` ×1). `npm run package` itself hit the
  known `@electron/get` `fetch failed` flakiness every prior round has
  logged; resolved this time by setting `ELECTRON_OVERRIDE_DIST_PATH` to
  the already-locally-cached Electron binary (`node_modules/electron/dist`)
  rather than retrying the network fetch blind — same root cause as every
  prior round's note, a slightly more targeted workaround.
- `npm run make` — failed once with the same `fetch failed` even with the
  override set (the Squirrel maker's own sub-step hit the same intermittent
  network wall), succeeded on an immediate retry with zero code changes —
  produced a Windows installer under `out/make`. Confirms this is
  environmental, not a Phase 4 code issue, consistent with every prior
  round's identical flakiness note.

**EC-10 (`tests/e2e/ec-10-filelock-queue.spec.ts`) design note:** Phase 4
has no attach-picker (TC-FLOW-005 stays deferred to Phase 5, per Phase 3's
own cross-phase-dependencies note), so there is exactly one way to drive
genuine same-file contention through the real chat UI this phase: a first
message creates a file and the test reads back whatever name Mazen's mock
actually gave it from the UI (never assumed), then a second message
`@mentions` two different installed staff and re-embeds that exact
filename string — `deputy.ts` resolves the same existing file id for both
children of that one message, and `AgentRuntime` enqueues both via
`Promise.all` nearly simultaneously, which `FileLock`/`TaskQueue` then
serialize for real. The test also had to route around a non-obvious
`\w`-vs-`\p{L}` regex mismatch: `deputy.ts`'s `FILE_TOKEN_RE` matches ASCII
`\w` only, but Mazen's filename-slugging logic keeps Vietnamese diacritics
verbatim — so the first message's leading words (which become the slug)
were deliberately written in plain ASCII to produce a filename the second
message's token match can actually recognize. This is a real, narrow
regex limitation worth a later phase's attention if a boss ever names a
file with Vietnamese diacritics in a follow-up message — not fixed this
round (out of this phase's own "Xong khi" scope) but worth flagging rather
than leaving an unexplained test-authoring workaround.

### 8. Acceptance criteria

- `npm run typecheck` / `npm run lint` — green (confirmed this round).
- `npm run package` / `npm run make` — green this round (both hit the
  known environmental `@electron/get` flakiness at least once; both
  succeeded on retry with zero code changes).
- `npm test` (Vitest) — `tests/unit/cost-calculation.spec.ts`,
  `tests/unit/file-lock.spec.ts`, `tests/unit/task-queue.spec.ts`,
  `tests/unit/agent-runtime.spec.ts`, `tests/unit/ipc-contract-phase4.spec.ts`
  green (Peter's sanity run: 104/104 — not the official number).
- `npm run e2e` (Playwright-Electron) — `tests/e2e/review-card.spec.ts`,
  `tests/e2e/ec-10-filelock-queue.spec.ts` green (Peter's sanity run:
  29/29 — not the official number).
- Test catalog IDs this phase gates on (`docs/test-plan/TEST_CASES.md`):
  TC-UNIT-016–021, TC-FLOW-007, TC-EC-10. **Confirmed by Gwen's official
  Round 5 run — the loop's last round: `npm test` 104/104, `npm run e2e`
  29/29 (run twice, no flakiness), combined 133/133 (100%), up from Round
  4's 90/90. Quality gate met. See `docs/test-plan/TEST_CASES.md`'s own
  updated Phase 4 entries and phase-gate mapping for the per-test detail.**

### 9. Design-fidelity addenda (Peter→Gwen→Kathy gated cycle, Rounds 9-11) —
    E13 "Yêu cầu sửa → DM prefill" (design frame f13-1)

This phase's `ReviewCard.tsx`/`ChatScreen.tsx` continued changing after the
original Phase 4 round (above) closed, under the gated UI-fidelity cycle,
not a new phase — full detail lives in `docs/TEST_RESULTS.md`'s Round 9/10
(Peter) sections; this is the short pointer for anyone reading this phase's
own module breakdown later.

- **Round 9** fixed the revision subject (`entry.fileName ?? entry.title`
  threaded through `ReviewCard`→`WorkspaceScreen`→`ChatScreen`) and added the
  design's ctx chip/hint/banner structurally, but left the prefill
  sentence's own wording as Phase 4's original app-invented "Sếp muốn sửa
  lại việc…" phrase — Kathy's Round 9 rescore found that phrase has zero
  matches anywhere in the design (checked against two independent frames,
  f13-1 and 14.15).
- **Round 10** corrected the sentence itself to the design's literal
  `"{name} ơi, sửa lại {file}: "` (`review.requestRevisionPrefill` in
  `vi.json`), moved sentence-building from `WorkspaceScreen` into
  `ChatScreen` (which already has the assignee's name via `channel.title`,
  avoiding a new roster fetch), added the ctx chip's missing file-type icon
  (extracting `ReviewCard`'s private `fileIconFor()` into a new shared
  module, **`src/renderer/data/file-icons.ts`**, to avoid an
  `eslint react-refresh/only-export-components` failure on a direct export),
  and moved the "Mở từ 'Yêu cầu sửa'" banner to the top of the thread
  (design position) instead of the bottom. `tests/e2e/review-card.spec.ts`'s
  pre-existing last assertion (`toHaveValue(/Sếp muốn sửa lại việc/)`) is
  now expected to fail as a direct, flagged consequence — left untouched by
  Peter (not his exception to use), pending Gwen's own "correcting a
  genuinely wrong test" call.
- `revision_round` (`src/db/schema.ts`) remains unwired as of Round 10 —
  confirmed (not just asserted) that the one test case it would serve,
  TC-EC-13, is itself gated to Phase 5 in `docs/test-plan/TEST_CASES.md`,
  so wiring even a non-agent subset (round-counting + cost display, which
  needs no AI reasoning) would reach into that phase's own test boundary
  from this cycle's Phase-1-4 scope — a sharper reason than "needs agent
  logic," worth knowing before Phase 5 picks this column up for real.
- **Round 11** closed the one remaining named E13 gap from Round 10: the
  design's `· E7 Kết quả tổng hợp` back-link on the "Mở từ 'Yêu cầu sửa'"
  banner. Confirmed directly against the design source that `#scrE7` is
  the "Cả đội" team-channel screen itself (`<h2 id="hE7">Kết quả tổng
  hợp</h2>`) — the same screen `review_card` messages already render on,
  not a new route. Since this app is a real SPA (no in-document anchor to
  jump to), the link is a real navigate-and-scroll action
  (`ChatScreen.onNavigateToMessage` → `WorkspaceScreen.navigateToMessage`),
  covering both shapes `review-card.spec.ts` already proves this flow can
  take: cross-channel (requested from "Cả đội," landing in the assignee's
  DM — a real channel switch) and same-channel (requested from inside the
  assignee's own DM directly — the origin channel is already active, only
  the scroll/highlight is real work). Stated limit: no retry if the
  target message isn't yet loaded when the effect runs; no pagination
  exists yet to make that a live failure mode. Same round also resolved a
  standing documentation question: the "E12 citation is likely wrong"
  note carried in `docs/TEST_RESULTS.md` since Round 9 was itself checked
  against the design source directly and found to be **mistaken** — E12
  is, and has always been, Settings (`<h2 id="hE12">Cài đặt</h2>`,
  frame 12.1); there is no frame titled "Ví & hạn mức" anywhere in the
  design file. Full detail: `docs/TEST_RESULTS.md`'s Round 11 (Peter)
  section.
- **Round 13** found and fixed a money-formatting bug in `ReviewCard.tsx`'s
  task-cost column (and the same bug, same fix, in `StaffProfilePanel.tsx`'s
  "Lương"/"Tháng này" rows — Đội S1-S5, not this phase's own screen but
  fixed by the same new shared module): every dollar figure across all 3
  relevant design sources uses a **comma** decimal separator ("$0,37"),
  never a period; `formatCost()`/`formatUsd()`/`formatPricePerMillion()`
  all built their strings off `toFixed(2)`, which always produces a
  period. New **`src/shared/format-money.ts`** (`formatUsdMicro`/
  `formatUsdWholeOrMicro`) now backs all 3 call sites. `KhoScreen.tsx`/
  `KhoDetailScreen.tsx` have the identical bug, deliberately left unfixed
  this round (item 14, not in this round's scope — see `docs/
  TEST_RESULTS.md`'s Round 13 (Peter) section for the full reasoning).
  Full detail, including the live-reachability proof (DS/Pro as Mazen's
  own backup provider; DS/Flash as "Quang"'s real installable price):
  `docs/TEST_RESULTS.md`'s Round 13 (Peter) section.

## Phase 5 — File và trình soạn (SUPERSEDED 2026-12-09 — see "Phase 5 (restarted)" below)

**This section describes the discarded Round 1/2 minimal-footprint
approach (only `genoffice`'s `zip-gate` ported, everything else hand-rolled
around a mammoth-based, bookkeeping-only `.docx` accept path) and does
NOT describe the app's current state.** Kept for history only, per
CLAUDE.md's own practice for superseded work. Read "## Phase 5 (restarted)
— File và trình soạn" further below for the real, full-integration state.

**Scope (SPEC.md §12 row 5):** Word/Excel/PowerPoint/PDF editor, folder
management, track changes, version history/undo. Gated cycle per
`CLAUDE.md`'s standing "Phase 5 onward" rule: Peter → Gwen → Kathy every
round, gate 80/100, ceiling 83.39/100 (per this round's own brief), default
cap 5 rounds for this phase's own cycle (not the prior cycle's raised 16).

**Round 1 scope decided and why:** FolderTree + a Word-shaped editor path,
full reasoning in `docs/TEST_RESULTS.md`'s "Phase 5 — Round 1 (Peter)"
section (not duplicated here — read that section for the complete
genoffice.git reuse/rewrite breakdown, file-by-file build list, and
disclosed Round-1 limitations). Summary only below.

### Module/file breakdown

- `src/shared/types.ts`, `src/shared/file-kind.ts`, `src/shared/ipc-channels.ts`
  — cross-process types + the `file.*`/`folder.*` IPC contract.
- `src/main/services/office-zip-gate.ts` — ported zip-bomb guard
  (`@genoffice/zip-gate`, Apache-2.0), used by `.docx`/`.xlsx`/`.pptx` reads.
- `src/main/services/file-service.ts` — open/accept/reject/version-history/
  restore/undo, hash/mtime external-modification detection, path-traversal
  guard.
- `src/main/services/folder-service.ts` — real recursive fs scan, rename,
  create-child, EC-19 duplicate-name rejection.
- `src/main/ipc/file.ts`, `src/main/ipc/folder.ts` — zod-validated,
  guarded IPC handlers; `file.chooseFolder` wires the real native dialog.
- `src/main/services/task-service.ts` — edited for backward compatibility
  only (optional `fileService` 2nd constructor param; `approve()`
  delegates change_set bookkeeping to `FileService` when wired).
- `src/renderer/store/workspace-store.ts` — `activeFileId`/`openFile`/
  `closeFile`, rail-only sidebar-mode rule preserved.
- `src/renderer/components/FolderTree.tsx` + `folder-tree.css` — real tree
  UI, replacing Phase 2's `Sidebar.tsx` placeholder.
- `src/renderer/screens/editors/EditorScreen.tsx` + `editor.css` — new
  directory, per the Phase 5 external-source mandate.
- `src/renderer/app/WorkspaceScreen.tsx`, `src/renderer/screens/settings/SettingsScreen.tsx`
  — main-pane wiring + the now-live "Đổi thư mục" button.
- `src/renderer/locales/vi.json` — new `folder.*`/`editor.*` namespaces.

**Build order:** shared types/IPC → main services → IPC handlers → main
wiring (`index.ts`/preload/global.d.ts) → renderer store → renderer
components/screens → locale strings → verification.

**Cross-phase dependencies:** `FileService` is now a dependency of Phase
4's `TaskService` (optional, backward-compatible) — any future Phase 4
work touching `TaskService.approve()`'s change_set path should be aware
`FileService.acceptChangeSet()` is now the real bookkeeping path when a
`FileService` is wired (which it always is in the real app; only tests
omit it).

**Design fidelity notes:** ribbon tab labels confirmed directly against
`project/exports/Word/02.png` ("Trang đầu · Chèn · Bố cục · Tham chiếu ·
Xem lại · Hiển thị"); file-type tile colors reuse the design's own
`--accent-word/-excel/-ppt/-pdf` tokens (`tokens.css` already reserved
these ahead of this phase). No spec/design conflict found this round.

**Reuse notes:** see `docs/TEST_RESULTS.md`'s Phase 5 Round 1 section —
`zip-gate` ported from genoffice; `docx-engine`/`pptx-engine`/
`xlsx-gateway`/`pdf2docx`/`native/xlsx-engine` deliberately NOT reused
this round (risk/scope call, not a spec/design conflict); nothing from
`docai/`/`electron/` existed to reuse for this specific surface.

**Acceptance criteria for this round:** `npm run typecheck` (3 configs),
`npm run lint`, `npm run make` — all run by Peter this round, all green.
`npm test`/`npm run e2e` deliberately not run by Peter — Gwen's official
numbers are pending as of this round. Test case IDs this round's new
coverage targets, **with an explicit file-naming gap disclosed**: Gwen's
catalog (`docs/test-plan/TEST_CASES.md`) names specific per-EC spec files
(`tests/e2e/ec-19-rename-conflict.spec.ts`, `ec-20-folder-missing.spec.ts`,
`ec-43-approved-then-wrong.spec.ts`, `ec-44-undo-dependent-task.spec.ts`,
`ec-45-version-history.spec.ts`, `tests/e2e/folder-tree.spec.ts`) that this
round did **not** create under those exact names. TC-UNIT-022..026 are
covered at the unit level (`tests/unit/file-service.spec.ts`,
`folder-service.spec.ts`, `office-zip-gate.spec.ts`); TC-FLOW-008's EC-19
case is covered, but bundled into `tests/e2e/folder-tree-and-editor.spec.ts`
rather than a standalone `ec-19-rename-conflict.spec.ts`. EC-20 (missing
folder), EC-43 (approved-then-wrong), EC-44 (undo dependent task) at the
e2e level, and EC-45 (version history UI) have **no e2e coverage yet** —
only EC-43/44's service-level logic is proven (TC-UNIT-025/026). Flagged
here for Gwen/the next round rather than claimed as done.

---

## Phase 5 (restarted) — File và trình soạn

**Active section — this describes the app's current, real state.**
Restarted 2026-12-09 per CLAUDE.md's "Phase 5 restarted with a
full-integration mandate": the discarded Round 1/2 work above is fully
reverted on the renderer/preload side; real genoffice engines
(`docx-engine`/`pptx-engine`/`xlsx-gateway`/`pdf2docx`/`zip-gate`) are
vendored and wired in place of the old mammoth-based/hand-rolled approach.
`agent-core` stays excluded (conflicts with Phase 4's own `AgentRuntime`).
Full round-by-round detail lives in `docs/TEST_RESULTS.md`'s "Phase 5
(restarted) — Round 1 (Peter)" section — summary only below.

### Module/file breakdown (current, real state)

**Vendored engines** (`src/main/vendor/genoffice/`, `.git` stripped before
copying, per CLAUDE.md's Phase 5 source directive): `docx-engine`,
`pptx-engine`, `xlsx-gateway`, `pdf2docx`, `font-metrics`, `zip-gate` (raw
source, unmodified except one import redirect), plus a new, small
`redact-range-shim/` package substituting for the one file these engines
need from the excluded `@genoffice/agent-core`. Built into `dist/`
(gitignored, regenerated) by `npm run build:vendor-genoffice`
(`tsc -p src/main/vendor/genoffice/tsconfig.json` + `scripts/copy-vendor-genoffice-assets.mjs`,
the latter added this round to copy the one non-`.ts` runtime asset pair
`tsc`'s own `.ts`/`.json`-only `include` never would), composed into
`npm run typecheck`. `tsconfig.main.json`'s `paths` and
`vite.main.config.ts`'s `resolve.alias` both point at that compiled
`dist/` output (never the raw `src/`), and `vitest.config.ts` now mirrors
the same aliases (added this round) so unit tests can import
`FileService`/`FolderService` too.

**Shared types/IPC** (`src/shared/`): `types.ts` (`FileKind`, `FolderNode`,
`FileContent` — real `paragraphs`/`grid`/`slides`/`unsupported` variants
per engine actually wired — `ChangeOp`, `ChangeSetDto`, `FileVersionDto`,
`FileOpenResult`, `DependentTaskWarning`, `UndoTaskResult`,
`FolderListResult`), `file-kind.ts`, `ipc-channels.ts`'s `file.*`/`folder.*`
namespaces.

**Main process** (`src/main/`):
- `services/file-service.ts` — real byte-level open/accept for `word`
  (`.docx` via `docx-engine`'s `parseDocx`/`saveDocx`, `.txt`/`.md` via
  plain `node:fs`) and `excel` (`.xlsx` via `xlsx-gateway`'s
  `readBasicWorkbook`/`readSheetRows`/`applyCellEditsToXlsx`); real
  **read-only** open for `ppt` (`.pptx` via `pptx-engine`'s `openPptx`) —
  accept is bookkeeping-only for ppt this round (no `savePptx` dirty-element
  model built yet); `pdf` deliberately **not wired** this round (disclosed
  gap, see below). Also: path-traversal/symlink-escape guard, hash/mtime
  external-modification detection (EC-04), 30-day version retention,
  restore/undo (EC-43/44/45), delete/rename cascades.
- `services/folder-service.ts` — real recursive fs scan, rename/
  createChild/createFile/deleteFolder, EC-19 duplicate-name rejection.
- `ipc/file.ts`, `ipc/folder.ts` — zod-validated, guarded handlers; one
  real bug fixed this round (`acceptChange` passed the same id twice).
- `services/task-service.ts` — **reverted to Phase 4's exact original**
  this round (no `FileService` dependency) after an in-progress attempt to
  wire one in broke the existing synchronous `approve()` contract
  (`tests/unit/agent-runtime.spec.ts`, `ipc/task.ts`) — see
  `docs/TEST_RESULTS.md`'s Round 1 section, bug #3, for the full story.
  The real byte-level "Duyệt" lives entirely in `FileService.acceptChangeSet()`
  via its own `file.acceptChange` IPC path (the Editor's pending-changes
  panel), not the chat review card's task-approve button — a capability
  split, not a loss.
- `index.ts` — **now actually constructs and registers** `FileService`/
  `FolderService` + their IPC (this was the biggest gap this round found:
  the services existed but were never wired in before this round).

**Preload + renderer types** (`src/preload/index.ts`,
`src/renderer/types/global.d.ts`): the full `file.*`/`folder.*` surface,
added this round (did not exist at all before).

**Renderer** (`src/renderer/`, all built fresh this round — the old
Round 1/2 versions were genuinely gone, confirmed before building):
- `components/FolderTree.tsx` + `folder-tree.css` — real tree, right-click
  context menu (4 items for a folder row, 2 for a file row — the design-
  frame-`#f10-6`-verified final model, built directly rather than via the
  old Round 1→2 "+"-button-then-context-menu path), inline rename/create,
  two-step delete, EC-19/EC-20 states.
- `screens/editors/EditorScreen.tsx` + `editor.css` — 2-column layout
  (docked `ChatScreen` + ribbon/document, per every Editors design frame),
  real per-`FileContent`-kind rendering (paragraphs/grid/slides/
  unsupported), pending-changes accept/reject, version history with
  restore/undo.
- `screens/chat/ChatScreen.tsx` — new optional `hideProfilePanel` prop
  (default `false`, every existing call site unaffected) for the docked
  column.
- `store/workspace-store.ts` — `activeFileId`/`openFile`/`closeFile`.
- `app/WorkspaceScreen.tsx`, `screens/settings/SettingsScreen.tsx` —
  main-pane wiring + the now-really-live "Đổi thư mục" button.
- `locales/vi.json` — `folder.*`/`editor.*` namespaces (copy reused from
  the discarded Round 2's own design-frame-verified strings where
  applicable — verified copy, not discarded code).

**Build/tooling fixes made this round** (none existed before, each a real
bug found by actually running the build, not by inspection alone):
`eslint.config.mjs` now ignores `src/main/vendor/genoffice/**` (was
linting ~8,180 files of third-party source under this project's own strict
rules); `vite.main.config.ts`'s vendor-build plugin now invokes `tsc` via
`process.execPath` directly instead of `spawnSync('npx.cmd', ...)` (the
latter threw `EINVAL` on this machine's Node/Windows combination,
reproduced standalone before fixing); `scripts/copy-vendor-genoffice-assets.mjs`
(new) copies the one non-`.ts` vendored runtime asset pair `tsc` never
would; `vitest.config.ts` gained the same `@genoffice/*` aliases
`vite.main.config.ts` already had.

**Build order:** vendor engines → shared types/IPC → main services → IPC
handlers → main wiring (`index.ts`/preload/`global.d.ts`) → renderer store
→ renderer components/screens → locale strings → verification
(typecheck/lint/make, this round; test/e2e is Gwen's).

**Cross-phase dependencies:** none against `TaskService` any more (see the
revert above) — Phase 4 is untouched by this phase now, by design.

**Design fidelity notes:** unchanged from the discarded round's own
verified findings (ribbon labels, context-menu order/labels, EC-19/
empty-state copy) — reused as verified copy, re-confirmed not re-derived.

**Reuse notes:** genoffice's real `docx-engine`/`pptx-engine`/
`xlsx-gateway`/`pdf2docx`/`zip-gate` are now genuinely vendored and wired
(not just `zip-gate` as the discarded round left it). `agent-core` remains
excluded; the one file needed from it is covered by the new
`redact-range-shim` substitute. `pdf2docx` is vendored and typechecks
clean but is **not yet wired into `FileService.readContent()`** — its own
runtime dependency (`@embedpdf/pdfium`) also isn't installed — disclosed
as the most obvious remaining full-integration gap for a following round.

**Acceptance criteria for this round:** `npm run typecheck` (vendor build +
3 project configs), `npm run lint`, `npm run make` — all run by Peter this
round, all green (`make` required two real fixes to get there — see above).
`npx vitest run tests/unit/file-service-genoffice-engines.spec.ts` (new
file, sanity-checked solo) — 5/5 passing, proving the real engine
round-trip (open + accept) for both `.docx` and `.xlsx` against hand-built
but genuinely valid OOXML fixtures. `npm test`/`npm run e2e` deliberately
not run by Peter — Gwen's official numbers are pending as of this round.
**No e2e coverage exists yet for `FolderTree`/`EditorScreen`** — disclosed
gap for a following round, not claimed as done.

**Round 1 official numbers (Gwen):** 210/210 (100%) combined test+e2e,
typecheck/lint clean. **Round 1 Kathy rescore:** 78.59/100 against this
phase's 80/100 gate (ceiling 83.39/100) — NOT MET by 1.41 points. Full
detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 1 (Gwen)"/
"...Round 1 (Kathy)" sections.

### Round 2 update (Peter, fidelity-gap-closing round — not fix-first)

Gwen's Round 1 gate was met (210/210), so Round 2 targeted Kathy's
prioritized fidelity gap list directly, not a regression fix. Full detail
in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 2 (Peter)" section
— summary:

1. **Fixed** `.mz-ed-del`'s color token (gray → `var(--error-text)`,
   matching `Word/05.png`'s red strikethrough — Kathy's Round 1 finding).
2. **Reconciled the Editors accept/reject UI shape** against the design:
   the persistent `.mz-ed-changes` side-panel list is gone, replaced by a
   floating `PendingChangeCard` per pending `change_set` (real staff
   avatar/name/relative-time, via a new `ChangeSetDto.createdAt`/
   `staffName`/`staffProvider` populated by a new `task`/`staff` LEFT JOIN
   in `FileService.openFile()` — no schema migration needed, `task`
   already had `created_at`/`assignee_staff_id`) plus a chat-thread-level
   bulk "N thay đổi · Duyệt tất cả / Bỏ tất cả" bar.
3. **Built** design frame `#f10-4`'s "Tạo file mới" dialog in `FolderTree`
   — a real Word/Excel/PowerPoint kind picker, replacing the old blank
   0-byte-stub inline create box. New `FolderService.createFileOfKind()` +
   `FileService.blankBufferForKind()` write a genuinely openable blank
   `.docx`/`.xlsx` (hand-built minimal OOXML, same technique
   `file-service-genoffice-engines.spec.ts` already proved); `.pptx`
   deliberately kept as the old empty-stub fallback (disclosed — a
   hand-built minimal pptx risks genoffice itself not being able to reopen
   it, given `pptx-engine`'s real master/layout/content-types dependency
   chain). The design's own "Người soạn" assignee/cost field is
   deliberately not reproduced — no task/staff object exists for a direct
   boss-create action in this phase's data model.
4. **Fixed** EC-19's dropped noun ("Đã có thư mục/file "{name}" ở đây...")
   — fell out cheaply from item 3's own refactor, since every remaining
   `EditMode` variant now unambiguously knows folder-vs-file. The other
   named copy adaptation (empty-state's trailing clause) was re-examined
   and deliberately left as-is — it's a real feature difference (native
   folder-picker dialog vs. the design's hypothetical chat-command), not a
   copy gap.

**Not attempted this round** (stated explicitly, not silently dropped):
`pdf2docx` wiring, the "Điều phối" 4th-row/Sidebar/Glossary-tooltip nits,
EC-20/43/44/45 e2e coverage, `.pptx`'s real write path, undo's
pre-confirmation UX.

**Known, disclosed e2e break (not fixed by Peter, per the hard rule — same
precedent as `sidebar-modes.spec.ts` in Round 1):**
`tests/e2e/folder-tree-editor.spec.ts`'s EC-19 test drives the old inline
`.mz-ft-input` file-creation box directly; that flow is now the new
`.mz-ft-newfile-modal` dialog. Flagged for Gwen's own narrow stale-test
exception, not silently shipped.

**New test files this round:**
`tests/unit/file-service-pending-change-meta.spec.ts` (3 tests),
`tests/unit/folder-service-create-file-of-kind.spec.ts` (4 tests) — both
passing solo and together with Round 1's `file-service-genoffice-engines.spec.ts`
(12/12 combined).

**Build verification:** `npm run typecheck`/`npm run lint` clean (re-run
after every substantive edit); `npm run make` green twice, including one
full clean `rm -rf .vite out` rebuild with `db/migrations` reconfirmed
bundled and the Squirrel installer produced. `npm test`/`npm run e2e`
deliberately not run by Peter this round — Gwen's official Round 2 numbers
are pending as of this entry.

### Round 2 update (Gwen, official test run) — REGRESSED, gate NOT met

**223/224 (99.55%) combined, down from Round 1's 210/210 (100%).** `npm test`
**154/154 (100%)**, clean. `npm run e2e`, clean rebuild, run twice
identically: **69/70**. The 1 failure is a **real, previously-undisclosed
regression**, not the EC-19 break Peter flagged (that one was confirmed and
fixed under my own narrow stale-test exception, same precedent as Round 1's
`sidebar-modes.spec.ts`): `EditorScreen.tsx`'s new `.mz-ed-pending-cards`
block renders **nothing at all** when `pendingChangeSets.length === 0`
(no empty-state element survived the removal of the old `.mz-ed-changes`
side panel), which breaks Round 1's own
`tests/e2e/folder-tree-editor.spec.ts` first test
(`getByText('Không có thay đổi nào đang chờ duyệt.')` now finds nothing).
I did not fix this myself — unlike the selector-only EC-19/`sidebar-modes`
cases, there is no equivalent new UI to retarget the assertion onto; the
design's own no-pending-changes frames (`Word/01–04.png`) need an explicit
call on whether they truly show nothing there, which is Peter's call to
make (or confirm) next round, not mine to guess at by silently deleting the
assertion. **This is this round's fix-first item.**

Also found, independently, while writing new coverage (not itself a broken
test, but worth weighing alongside the regression): `agents/tools.ts`'s
`create_file` tool writes `file.path` as a logical `"Documents/<name>"`
string that never matches anything `FolderService.scanDir()`'s real
on-disk walk will find, and nothing outside `FolderTree` can open
`EditorScreen` — so this round's new `PendingChangeCard`/bulk-bar UI has no
real path from a chat task to ever being populated by an actual boss yet;
my own new e2e coverage for it (below) necessarily seeds `change_set`/
`task`/`staff` rows directly via a second sqlite connection rather than
driving the real chat pipeline, and says so in the file's own doc comment.

Independently re-verified (reading the code, not trusting the summary)
both things the coordinator specifically asked about: the `task`/`staff`
LEFT JOIN really does leave `createdAt`/`staffName`/`staffProvider` `null`
for a deputy-run task without crashing (confirmed via a real UI test, not
just type-checking); the `.pptx` create-file fallback really does write a
safe, intentional 0-byte buffer that degrades to the ordinary
unsupported-preview state through the real UI, not a crash or silent
corruption.

**New test files this round:** `tests/e2e/editor-pending-change-card.spec.ts`
(3 tests) and `tests/e2e/folder-tree-newfile-dialog.spec.ts` (4 tests), both
100% passing both e2e runs — proving `PendingChangeCard`/the bulk-approve
bar's real accept/reject/bulk-action IPC wiring and frame `#f10-4`'s real
`.docx`/`.xlsx` byte-level creation (plus the disclosed `.pptx` stub's safe
fallback) through the real UI, not just Peter's own solo unit-test sanity
runs.

Full detail — the exact failing assertion, the exact line of
`EditorScreen.tsx` responsible, the integration-gap analysis, and all 7 new
tests' own scope — in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) —
Round 2 (Gwen) — official test run" section. Per the quality gate, this
hands back to Peter for a fix-first round, not forward to Kathy for a
rescore yet (that's the coordinator's call to make explicitly if they choose
to get an interim Kathy read anyway).

### Round 3 update (Peter, fix-first) — both Round 2 items resolved, plus a higher-priority user-reported packaging bug

**Item 0, added mid-round (critical, user-reported — fixed and independently
re-verified):** the actually-installed packaged app opened and then showed
nothing. Root cause: `@electron-forge/plugin-vite`'s auto-set
`packagerConfig.ignore` excludes everything outside `.vite/**`, so
`better-sqlite3` (deliberately `external` in `vite.main.config.ts` — a
native addon Rollup can't bundle) was never copied into the packaged app at
all, confirmed via `@electron/asar list` on the pre-fix asar (114 entries,
zero `node_modules`). `require('better-sqlite3')` in `client.ts`'s
`openDatabase()` threw `MODULE_NOT_FOUND` as an unhandled rejection inside
`app.whenReady().then(...)`, so `createWindow()` was never reached — the
main process lingered (confirmed via `tasklist`) with no window ever
appearing. Every round's own e2e suite missed this because Playwright runs
`.vite/build/main.cjs` directly against the dev checkout's real
`node_modules`, never the packaged `out/**` tree — a disclosed-but-never-
closed gap across many rounds, finally explained. Fixed in `forge.config.ts`
across four settings, each found/corrected by actually rebuilding and
re-inspecting the asar after every attempt (not assumed correct on paper):
a custom `packagerConfig.ignore` admitting `node_modules/better-sqlite3/**`
alongside `.vite/**` (first attempt used a plain `startsWith` check that
silently failed — the packager's copy walker stops recursing into a
directory the instant the filter excludes it, so `/node_modules` itself
being excluded meant it never even looked inside; fixed with a proper
ancestor/descendant check); `asar.unpack: '**/*.node'` (a sealed asar can't
`dlopen` a native addon — Electron's documented fix, verified via
`@electron/packager`'s own types); `prune: false` (found only after a
second re-listing showed ~108 harmless-but-needless empty directory stubs,
one per production `dependencies` entry — `@electron/packager` defaults
`prune: true`, which routes every `node_modules/<pkg>` root through its own
heuristic instead of the custom `ignore`, bypassing it for that one
decision); `rebuildConfig.ignoreModules: ['better-sqlite3']` (once actually
copied, Forge's automatic native-rebuild step tried `node-gyp` from source
and failed outright on this VS-Build-Tools-less machine — unnecessary,
since `better-sqlite3`'s shipped binary is N-API/ABI-stable and needs no
Electron-specific rebuild). **Independently re-verified past "`make` exits
0"**: re-listed the final asar (194 entries, exactly `.vite/**` +
`node_modules/better-sqlite3`, no stray stubs), confirmed
`app.asar.unpacked/node_modules/better-sqlite3/prebuilds/*.node` present on
disk, then **actually launched the real packaged exe** and watched
`tasklist` show 4 live processes (main+renderer+GPU+one more) stay alive
past 13 seconds with the captured log showing the renderer genuinely
loading `index.html` from inside the asar and executing real UI JS, zero
errors anywhere (only a pre-existing, unrelated CSP font warning). Killed
the test processes cleanly afterward. Not added as an automated test this
round — this bug class is structurally invisible to this project's own
`_electron.launch()`-against-the-dev-tree e2e convention; manual
verification against the real artifact is the correct rigor here, not a
gap. Full detail in `docs/TEST_RESULTS.md`'s Round 3 "Item 0" section.

**Item 1 (the empty-state regression) resolved by design evidence, no code
change:** re-fetched `Word/01.png`–`04.png` fresh from the design artifact.
All four frames show an edit already applied ("Đã đổi…"/"Đã đánh số…", past
tense, no Duyệt/Bỏ buttons) against a file with zero pending `change_set`s,
and none of them render anything at all in the area below the ribbon —
no heading, no placeholder text. Conclusion: `EditorScreen.tsx`'s existing
`{pendingChangeSets.length > 0 ? ... : null}` already matches the design
exactly; this was never a fidelity regression, only an old test assertion
(the pre-redesign side panel's own empty-state copy) outliving the panel it
described. No `EditorScreen.tsx` change was needed. Removed the two now
conclusively-dead `vi.json` keys (`pendingChangesHeading`/`noPendingChanges`,
confirmed via `Grep` that nothing references them) rather than leaving them
"unused, harmless." Told Gwen explicitly: the empty-state copy does not come
back — hers to retarget/remove `folder-tree-editor.spec.ts` line 116 under
her own narrow stale-test exception.

**Item 2 (the create_file real-path integration gap) fixed, not deferred:**
`agents/tools.ts`'s `create_file` previously always wrote a logical
`"Documents/<name>"` placeholder path, regardless of whether the boss had
chosen a real working folder — `ToolContext` had no way to even receive
`settings.defaultFolder`. Fixed across three files: `tools.ts`'s
`ToolContext` gained an optional `defaultFolderPath`; its
`ensureDefaultFolder()` became `resolveDefaultFolder()`, matching/creating
the `folder` row by the *real* chosen path (same idempotent-by-path
convention `FolderService` already uses) when one exists, falling back to
the old `'Documents'` placeholder (now matched by its own literal path, not
by `isDefault` generally) when none does; `staff.ts`'s `runStaffTask()`
gained optional `fileService`/`defaultFolderPath` params and a new
`materializeCreatedFile()` helper that performs the real async disk write
(reusing `FileService.blankBufferForKind()`, same buffer
`FolderService.createFileOfKind()` already writes) once `create_file`
reports a real target path, tracked in a `pendingWrites` array and awaited
before the task run completes (since the Gateway client's own `onEvent`
callback must stay synchronous); `agent-runtime.ts`'s constructor gained two
optional trailing params (`fileService`, `settingsService`), read fresh per
run (not cached), threaded through from the one production call site in
`index.ts`. Every new param is optional/trailing specifically so
`tests/unit/agent-runtime.spec.ts` (untouched, predates this fix) keeps
compiling and behaving exactly as before. New file,
`tests/unit/agent-runtime-create-file-real-path.spec.ts` (3 tests), proves
the fix through the real `AgentRuntime`/`staff.ts`/`tools.ts` plumbing (not
a hand-built `ToolContext`): a real tmp-dir `defaultFolder` produces a real,
non-empty, re-openable `.xlsx` that `FolderService.list()`'s own
`fs.readdirSync` scan actually finds; no `defaultFolder` falls back to the
old placeholder unchanged; no `fileService`/`settingsService` at all still
runs without throwing. 17/17 passing (new file + the 3 pre-existing files
it must not regress).

**Disclosed, not closed this round:** a real end-to-end e2e test driving the
actual chat UI (real `defaultFolder` chosen, through to a real
`PendingChangeCard` rendering) was not written — that's new Phase 5 e2e
scope beyond a fix-first round's mandate, left for Gwen/a later round.
`tests/e2e/editor-pending-change-card.spec.ts`'s own doc comment (Round 2)
describing the gap as DB-seeding-only remains literally accurate for that
file (untouched, per the hard rule) even though the underlying app gap it
describes is now fixed.

**Build verification:** `npm run typecheck`/`npm run lint` clean (re-run
after every substantive edit, including the `vi.json` key removal);
`npx vitest run` on the new file plus the three it must not regress —
17/17; `npm run make`, one full clean `rm -rf .vite out` rebuild — green,
`db/migrations` reconfirmed bundled, installer produced. `npm test`/
`npm run e2e` deliberately not run by Peter this round — Gwen's official
run is the number of record, judged against Round 1's 210/210 baseline
(Round 2's 223/224 was the regression this round exists to fix).

Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 3
(Peter) — fix-first" section. Hands off to Gwen for her official Round 3
run next.

### Round 4 update (Peter) — real direct editing, triggered by a confirmed user complaint

**Trigger:** the user directly reported, after Round 3 shipped, "the Word
interface is still completely missing the editing features that genoffice
has" — and was correct. Through Round 3, `EditorScreen.tsx`'s `.mz-ed-doc`
was plain static text with no `contentEditable`, no keystroke handling at
all; the ribbon's five non-Home tabs were `disabled`, and even the Trang đầu
(Home) tab had no real command behind it — the whole surface only ever
*reviewed* AI-proposed `change_set`s (accept/reject), with no path at all
for the boss to type directly into a document. This round builds that path,
scoped deliberately (see "Explicitly out of scope" below) rather than
attempting the whole ribbon at once.

**What was built, by file:**

- **`src/shared/types.ts`** — new `FormattedRun { text; bold?; italic?;
  underline? }` (the minimal slice of genoffice `docx-engine`'s own real
  `Run` model a boss's direct typing can produce and have genuinely
  persisted); `FileOpenResult` gained `editableParagraphs: FormattedRun[][] |
  null`. Deliberately **not** added to `FileContent`'s own `paragraphs`
  variant — `tests/unit/file-service-genoffice-engines.spec.ts` and
  `tests/unit/folder-service-create-file-of-kind.spec.ts` both assert
  `.content` via `toEqual({ kind: 'paragraphs', paragraphs: [...] })` (exact
  object equality, no extra keys tolerated), and those are pre-existing test
  files this round must not edit. Keeping the new edit-surface data on a
  separate `FileOpenResult` field instead avoids touching that shape at all
  — confirmed safe by grepping every `.content`/`FileOpenResult` reference
  across `tests/unit`+`tests/e2e` before deciding this, not assumed.
- **`src/main/services/file-service.ts`** — `docxEditableSlots()` (the real
  editable text-paragraph slots: block type `paragraph`/`heading`/
  `listItem` only, deliberately narrower than the pre-existing
  `docxVisibleParagraphs()` the AI change-set path already uses, which
  doesn't filter by block type at all); `hasNonTextVisibleBlocks()`;
  `runXml()`/`paragraphXml()` (real `<w:r><w:rPr><w:b/>.../></w:rPr><w:t/>
  </w:r>` generation — bold/italic/underline only, same "self-contained
  OOXML fragment" `SaveBlock` technique the existing AI-insert path already
  uses); `buildDirectEditSaveBlocks()` (see "Design decision" below);
  `saveDirectEdit(fileId, paragraphs)` (writes real bytes immediately — no
  pending/accept step, since the boss *is* the one typing — snapshots a new
  `file_version` the same way `acceptChangeSet`/`restoreVersion` already
  do: `author: 'boss'`, `approvedTaskId: null`); `openFile()` now also
  computes and returns `editableParagraphs` (re-parses the already-read
  buffer into docx-engine's block model for `.docx`; trivial 1:1 for
  `.txt`/`.md`).
- **`src/shared/ipc-channels.ts`** — `file.save`, previously a reserved
  placeholder whose own comment explicitly said "the editor's own 'Lưu'
  action is the track-changes accept/reject pair... not a free-text
  overwrite," now backs the real direct-edit save. That old comment was
  written under the Round 1–3 assumption this round's own trigger disproved
  — updated in place to describe what it actually does now.
- **`src/main/ipc/file.ts`** — new `IPC.file.save` handler, zod-validated
  (`formattedRunSchema`, bounded arrays) args, calls
  `fileService.saveDirectEdit()`.
- **`src/preload/index.ts` / `src/renderer/types/global.d.ts`** —
  `file.saveDocument(fileId, paragraphs)` exposed/typed.
- **`src/renderer/screens/editors/EditorScreen.tsx`** — the real editing
  surface: `rebuildEditableDom()`/`buildParagraphElement()` (imperatively
  builds a real `<p>`-per-paragraph DOM tree from `editableParagraphs`, one
  nested `<b>`/`<i>`/`<u>` per formatted run); `serializeEditableDoc()`/
  `collectRuns()`/`paragraphElementToRuns()` (walks the boss-edited DOM back
  into `FormattedRun[][]` on save); `toggleFormat()` (real
  `document.execCommand('bold'|'italic'|'underline')` over the current
  selection — Electron's renderer *is* Chromium, so this is a real native
  browser editing command, not a hand-rolled substitute); `handleSave()`/
  `handleSaveAndHistory()`. The document canvas now renders a real
  `contentEditable` `.mz-ed-doc-editable` div (uncontrolled — the DOM, not
  React state, is the source of truth while typing, guarded against a
  concurrent `load()` clobbering an in-progress edit via the new `dirty`
  flag) whenever there's no pending AI proposal and the file is a `word`
  document; a new Trang-đầu-only `.mz-ed-toolbar` row adds real Bold/Italic/
  Underline buttons (`onMouseDown` `preventDefault()` keeps the text
  selection alive across the click); the existing "Lưu & lịch sử" header
  button now saves first (if dirty) before opening history, and Ctrl+S
  saves directly — both genuinely call through to `saveDirectEdit`.
- **`src/renderer/screens/editors/editor.css`** — `.mz-ed-dirty-dot`,
  `.mz-ed-save-error`, `.mz-ed-toolbar`/`.mz-ed-toolbar-btn`,
  `.mz-ed-doc-editable` (cursor/focus). Disclosed explicitly: none of these
  have a design frame of their own — every `Word/*.png` reference frame
  shows zero unsaved edits in flight, so there's nothing in the design to
  match pixel-for-pixel for this specific state; these are minimal,
  token-consistent additions for a state the static mockups don't depict,
  not a fidelity regression against a frame that does.
- **`src/renderer/locales/vi.json`** — `editor.saving`/`unsavedIndicator`/
  `saveFailed`/`formatBold`/`formatItalic`/`formatUnderline` (all new keys,
  no existing key's copy changed).
- **`tests/unit/file-service-direct-edit.spec.ts`** (new file, 5 tests) —
  proves `editableParagraphs` round-trips real bold/italic/underline through
  a fresh re-parse of the real bytes on disk (not the in-memory state);
  `.txt` direct-edit writes real plain text; and the table-safety guard
  (below) both preserves a real `<w:tbl>` untouched when paragraph count
  matches, and rejects (rather than guessing) a mismatched count against a
  table-containing document, with the original bytes confirmed untouched on
  rejection.

**Design decision — why direct-edit save is more conservative than the
existing AI change-set path around tables/images:** the pre-existing
`buildDocxSaveBlocks()` (AI change-set accept path, untouched this round)
already has a disclosed limitation — it filters visible blocks by
`docxIndex`/`hidden` only, not by block type, so a `table`/`image` block
already renders as an empty-text line in that path today. Replacing that
same slot wholesale with a freshly generated plain paragraph (what a naive
direct-edit implementation would do) would silently destroy a real table or
image the moment the boss saved *any* edit anywhere in the document — a
data-loss bug, not a deferred feature. `buildDirectEditSaveBlocks()` instead:
when the document has no non-text block at all (the common case — most
boss-created or AI-authored files), the boss may freely add/remove
paragraphs, since every slot is text and there's no positional ambiguity.
When the document *does* contain a table/image, direct-edit save only
proceeds when the edited paragraph count exactly matches the original
text-slot count (text/formatting edited in place, not added/removed) —
every other real block is kept via `{ kind: 'original' }`, untouched. A
mismatched count in that case throws a clear, named error rather than
guessing which paragraph was added/removed relative to the table's fixed
position; the boss sees it as a normal save error, not silent corruption.
Verified empirically (not just reasoned about) via the new unit test's
table fixture: a real `<w:tbl>` with real cell text survives a direct-edit
save of the surrounding paragraphs byte-for-byte, and a paragraph-count
change against the same document is rejected with the original bytes
confirmed unmodified.

**What this round deliberately did NOT attempt, stated per the round's own
instruction rather than left undisclosed:**

1. **Track changes for the boss's own direct edits** (item 3 of the round's
   brief) — genoffice's real `SaveBlock.revision`/`RevisionInfo` plumbing
   could mark a replaced paragraph as a tracked `w:del`+`w:ins` pair, but
   doing this *correctly* for arbitrary direct edits needs real diffing
   (which paragraph actually changed vs. which is genuinely new/removed),
   and an incorrect tracked-change pair risks producing structurally invalid
   or misleading revision markup — a correctness problem that deserves its
   own focused round, not a bolt-on under this round's time budget. Deferred
   explicitly, not attempted partially. SPEC.md §6's "track changes" row is
   satisfied this round only for AI-proposed edits (pre-existing, Round
   1–3), not yet for the boss's own direct edits.
2. **Tables, images, mail-merge, content controls, charts, headers/footers,
   paragraph styles beyond bold/italic/underline** — named explicitly in the
   round's own scope boundary. The table-safety guard above exists
   specifically so that *not supporting* table editing never means
   *destroying* an existing table — but editing a table's own cells, or
   inserting a new one, is not built this round.
3. **Excel/PowerPoint-equivalent direct editing** — this round is Word-only,
   per the user's own specific complaint; `grid`/`slides` content kinds stay
   read-only.
4. **Editing concurrently with a pending AI proposal** — `isEditableSurface`
   is `false` whenever `pendingChangeSets.length > 0`; the boss reviews a
   pending proposal via the existing Duyệt/Bỏ cards, never by typing over
   the diff-preview. A judgment call, not a limitation the engine forces —
   revisit if a future round's design evidence says otherwise.

**Build/test verification (all run by Peter, re-run after every substantive
edit, final state below):**

- `npm run typecheck` (vendor build + 3 project configs, including the new
  unit spec) — clean, 0 errors.
- `npm run lint` (`eslint . --max-warnings 0`, whole repo) — clean, 0
  warnings/errors.
- `npx vitest run`, full suite — **162/162 passing** (157 pre-existing +
  5 new in `file-service-direct-edit.spec.ts`), no regressions.
- `npm run package` then `npm run make`, each from a clean `rm -rf .vite
  out` — both green; installer produced at `out/make/squirrel.windows/x64/`.
- **Real, end-to-end manual verification through the actual packaged dev
  build** (an ad-hoc Playwright `_electron` script, run from the repo root
  so Node's module resolution works, deleted immediately after — never
  committed, per the "ad hoc verification scripts are new files, not edits,
  and don't belong in `tests/**`" rule): launched the real app, logged in,
  opened a real `.docx` through the real `FolderTree`→`EditorScreen` path,
  typed real replacement text into the real `contentEditable` surface via
  real keyboard events (not DOM poking), clicked the real Bold ribbon
  button, saved via Ctrl+S, confirmed the dirty indicator cleared, closed
  the app, and **independently re-read the real bytes on disk** — the saved
  `word/document.xml` contains exactly `<w:r><w:rPr><w:b/></w:rPr><w:t
  xml:space="preserve">Da sua truc tiep boi sep</w:t></w:r>`, with the
  original text gone. Then **relaunched the app fresh** (new process,
  same real file) and reopened the file through the real UI: the editable
  surface rendered `<p><b>Da sua truc tiep boi sep</b></p>` — the edit and
  bold formatting both genuinely survived a full close/reopen cycle, not
  just an in-memory illusion. This directly answers the user's complaint
  with a real, verified fix rather than a claim.
- Did **not** run `npm test`/`npm run e2e` (the official suite commands)
  myself — Gwen's official run is the number of record, per the mission's
  own division of labor; the `npx vitest run` above is the same "run
  relevant unit tests myself to confirm the build" step prior rounds have
  also done (e.g. Round 3's own 17/17 solo run), not a substitute for her
  official number.

**Reuse vs. fresh vs. deliberately diverged:**

- **Reused:** `patch.ts`'s own "self-contained OOXML fragment" `SaveBlock`
  `kind: 'xml'` technique (already used by the pre-existing AI-insert path,
  now also used for direct-edit paragraph replacement); `snapshotVersion()`/
  the `acceptChangeSet()`-style write-then-hash-update sequence (reused
  verbatim by `saveDirectEdit()`); the design's own existing "Lưu & lịch sử"
  header button (repurposed to genuinely save, not replaced with a new
  button — consistent with the round brief's own framing).
- **Fresh:** `docxEditableSlots()`/`hasNonTextVisibleBlocks()`/
  `buildDirectEditSaveBlocks()`'s table-safety design; the renderer's
  `contentEditable`-based editing surface and DOM-serialization helpers
  (none of this existed before — Round 1–3 never built *any* direct-typing
  surface, only the AI-diff-review one).
- **Deliberately diverged from a naive "just make `.mz-ed-doc`
  `contentEditable`" approach:** adding the stricter `docxEditableSlots()`
  type filter (rather than reusing `docxVisibleParagraphs()` as-is for the
  save path) specifically to avoid the table/image data-loss risk described
  above — a real correctness improvement for the *save* path, kept
  deliberately separate from the pre-existing *display* path's own looser
  filter so no existing passing test's exact-equality assertions on
  `content.paragraphs` are disturbed.
- **No spec/design conflict found this round** — SPEC.md §6 explicitly
  wants a real ribbon and track changes for the Trình soạn screen; this
  round is a correction toward that requirement, not a deviation from it.
  The deferred items (tables/images/full track-changes) are scope-bounding
  within the same requirement, not a disagreement with it.

Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 4
(Peter)" section. Hands off to Gwen for her official Round 4 run next.

### Round 4 (Gwen, official) and Round 2 (Kathy) rescore

Gwen's official Round 4 run: `typecheck`/`lint` green, `npm test` 162/162,
`npm run e2e` 71/71 both runs — **combined 233/233 (100%)**, up from Round
3's 227/227, gate met, zero regressions.

Kathy's Round 2 rescore (covering the cumulative effect of Rounds 2-4):
**79.74/100** against this restarted cycle's own recalculated 80/100 gate
(ceiling 83.39/100) — NOT MET, by only 0.26 points. Her prioritized list for
the next round, in order: (1) reconcile `.mz-ed-bulk-bar`'s placement so it
reads as an inline annotation on the proposing chat message, not a
standalone footer; (2) build out the design's own secondary "format group"
toolbar beyond Bold/Italic/Underline (font family/size, the 2 "AaBb" style
presets, alignment); (3) render that toolbar during a pending-review state
too, not just direct-edit mode; (4)-(9) lower-priority FolderTree/pptx/
pdf2docx/undo-UX/nits/e2e-coverage items carried forward. Full detail in
`docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 2 (Kathy) — rescore"
section.

### Round 5 update (Peter) — closing Kathy's Round 2 priority items 1-3

**Found, not assumed:** items 1-3 were already substantially coded in
`EditorScreen.tsx`/`ChatScreen.tsx`/`file-service.ts`/`src/shared/types.ts`
from an interrupted prior pass of this exact round (their own "Round 5" doc
comments were already present, e.g. `bulkBarContent`/`bulkBarMessageId` in
`ChatScreen.tsx`, the full secondary-toolbar JSX in `EditorScreen.tsx`,
`FormattedRun.fontFamily`/`fontSizeHalfPoints` and `ParagraphAlign` in
`types.ts`) — but the build was broken (`npm run typecheck` failed with 5
errors: an undefined `AlignIcon` component referenced 3 times, and 2
`string | undefined` narrowing errors from a regex capture group under
`noUncheckedIndexedAccess`) and `editor.css` had never been updated for the
new toolbar/bulk-bar markup, so none of it had ever actually rendered or
been visually verified. This round's real work was finishing and verifying
that state, not reinventing it:

- Fixed the 5 `tsc` errors: added a real `AlignIcon` function component
  (24x24 stroke-icon SVG, same convention `AttachButton.tsx`/
  `SendButton.tsx` already use — not a new icon style invented for this
  screen) for the 3 alignment buttons; asserted the regex capture group as
  `string` at both call sites (the capturing group is always present when
  the outer match succeeds; `noUncheckedIndexedAccess` just can't see that).
- Wrote the missing `editor.css`: `.mz-ed-toolbar-group-btn`/`-select`/
  `-select-size`/`-style-btn`/`-sep` for the new secondary-toolbar row's
  controls (reusing the pre-existing `.mz-ed-toolbar`/`.mz-ed-toolbar-btn`
  sizing, not a second toolbar); `.mz-ed-toolbar` itself gained `flex-wrap`
  since the row now has far more controls than the original 3; widened the
  font-family select (108px→142px after an iteration, confirmed by
  screenshot that "Times New Roman" no longer truncates).
- Restyled `.mz-ed-bulk-bar` from Round 2-4's bordered, backgrounded footer
  strip to a plain inline-text annotation (no border, no background,
  `margin-top: 6px`) — matching the design's own plain-text rendering now
  that `ChatScreen.tsx`'s pre-existing `bulkBarMessageId` matching logic
  renders it nested inside the proposing `review_card` message's own
  `.mz-cm-bd` bubble column, not as a sibling under `.mz-ed-chat`. Added
  `.mz-ed-bulk-check` styling for the leading checkmark glyph (now
  `--success-text` green) and removed the now-stale "isolates ChatScreen's
  own height:100% root from .mz-ed-bulk-bar's sibling space" comment on
  `.mz-ed-chat-thread` (there is no sibling bulk bar any more to isolate
  against).

**Build verification:** `npm run typecheck` green (3 configs). `npm run
lint` green (0 warnings). Targeted `npx vitest run` on the 3 editor-adjacent
unit spec files — 13/13, unaffected (this round only touched renderer
JSX/CSS, not `file-service.ts`). `rm -rf .vite out && npm run package` green
twice (once before, once after a CSS width tweak). All 3 pre-existing,
untouched editor-related e2e spec files (`editor-direct-edit-save.spec.ts`,
`editor-pending-change-card.spec.ts`, `folder-tree-editor.spec.ts`) run
unmodified — 8/8 passing, confirming nothing in the existing suite broke.

**Live verification (per the hard rule — own disposable spec/config at the
repo root, never editing `tests/**`, deleted immediately after use, same
pattern Kathy's own Round 2 rescore used):** launched the real packaged app,
seeded a real `staff`/`channel`/`task`/`review_card` `message`/`change_set`
row set directly via sqlite (same direct-seeding convention
`editor-pending-change-card.spec.ts` already established), opened the real
file through `FolderTree`→`EditorScreen`, and confirmed via both DOM
queries and screenshots: the bulk bar (`.mz-ed-bulk-bar`) is genuinely
nested inside the review-card message's own bubble (`.mz-cm:has(.mz-ed-bulk
-bar)` count = 1, same as the unqualified count), sitting well above the
chat composer in the DOM/visual order (not a pinned-below footer); the
secondary toolbar's full control set (2 group buttons for Đội/Dán + 2 more
for Theo dõi sửa/Ghi chú = 4, 2 selects for font/size, 2 style-preset
buttons, 3 alignment buttons) is present and renders during the
pending-review state (the floating `PendingChangeCard` and the secondary
toolbar visible in the same screenshot, side by side) — not gated behind
`isEditableSurface` the way the format controls' own `disabled` state is.

**Reuse vs. fresh vs. deliberately diverged:** Reused — the interrupted
prior pass's own `bulkBarContent`/`bulkBarMessageId` design in
`ChatScreen.tsx` and the `FormattedRun`/`ParagraphAlign` font/align plumbing
in `file-service.ts`/`types.ts`, after independently re-reading and
confirming each was sound (not blindly trusted). Fresh — `AlignIcon`, the
`editor.css` additions, the bulk-bar restyle, the font-select width fix.
No spec/design conflict found this round — this is a fidelity-closing round
against Kathy's own prior findings, not new scope.

Full detail, file-by-file, in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted)
— Round 5 (Peter)" section. Hands off to Gwen for her official Round 5 run
next.

### Round 6 (Peter) — `pdf2docx` wiring + `.pptx`'s real write path

Not a regression-fix round — the 80/100 fidelity gate was already met at
Kathy's Round 3 rescore (80.14/100). The user chose to keep going past the
gate specifically to close two items carried forward since Round 1 of this
cycle: `pdf2docx` wiring (PDF read path) and `.pptx`'s real write path. Both
closed this round: new `src/main/services/pdf-engine.ts` (lazily-initialized
PDFium loader, with a real bug found and fixed — the missing
`_PDFiumExt_Init()` call after `init()`), a new `FileContent.pdf` kind and
`readContent()` branch feeding `pdf2docx`'s converted bytes into the
existing `docx-engine` paragraph reader; a new `ChangeOp.setSlideText`
variant, `FileService.applySlideTextEdit()`, and a real `ppt` branch in
`acceptChangeSet()` using `pptx-engine`'s real `openPptx`/`savePptx`. 3 new
npm dependencies (`@embedpdf/pdfium`, `bidi-js`, `@types/emscripten`
dev-only); `@embedpdf/pdfium` added to the `external`/KEEP-allowlist pattern
`better-sqlite3` already uses. 2 new unit spec files
(`file-service-pdf-read.spec.ts`, `file-service-pptx-write.spec.ts`), own
sanity run 168/168 unit, typecheck/lint clean, packaged exe launched and
stayed stable, disposable live-UI checks for both paths (deleted after use).
Full detail, file-by-file, in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted)
— Round 6 (Peter)" section. Hands off to Gwen for her official Round 6 run.

### Round 6 (Gwen, official)

Confirmed Round 5's own baseline directly from `docs/TEST_RESULTS.md`
(233/233, 162 unit + 71 e2e) before running anything. `typecheck`/`lint`
green (4 steps: `build:vendor-genoffice` + main/renderer/e2e configs) —
confirms the vendored `pdf2docx` subtree and its 3 new real dependencies now
genuinely compile. `npx vitest run` (full suite) **168/168 (100%)** across
30 spec files, +6 net-new vs. Round 5's 162/162 across 28 files (Peter's 2
pdf-read + 4 pptx-write tests), zero regressions. Clean rebuild (`rm -rf
.vite out && npm run package`) hit no disk-space obstacle this round (7.1GB
free on `C:`) and succeeded on the first attempt. Independently re-listed
the packaged `app.asar` myself (not trusting Peter's own count): **216
entries**, matching his claim exactly (+22 vs. Round 3/5's 194); isolated
the diff to confirm by name that 21 of those 22 are real
`node_modules/@embedpdf/pdfium/**` files including `dist/pdfium.wasm`
itself, physically present. Actually launched the real packaged exe: 4
processes alive and stable 8+ seconds, only the two pre-existing Electron
deprecation warnings in the log, zero `MODULE_NOT_FOUND`/exceptions; killed
and confirmed none left running. `npm run e2e` run twice off that rebuild —
**71/71 (100%) both runs**, no flakiness, unchanged count from Round 5 (no
new `tests/e2e/*` catalog file this round). **Combined `test`+`e2e`:
239/239 (100%)**, +6 vs. Round 5's 233/233 — **gate met, and by the
stronger measure (strictly higher, not just the flat-at-ceiling
exception)**.

**Independent stress-test of both new integration points**, per this
round's own brief (own disposable specs, not Peter's already-deleted ones):
(1) PDF read — a disposable e2e spec with my own hand-built PDF fixture and
own text string, driven through the real UI, confirmed `.mz-ed-doc` shows
the real pdf2docx-converted text and `.mz-ed-unsupported` has zero matches.
(2) `.pptx` write — direct `@genoffice/pptx-engine` imports don't resolve
from `tests/e2e/*` (confirmed by hitting a real `Cannot find module
'@genoffice/zip-gate'` error first: `tsconfig.e2e.json` carries no
`@genoffice/*` path entries, unlike `vitest.config.ts`/
`vite.main.config.ts`), so I built the starting fixture through the real
engine via a separate disposable vitest spec, then drove the real UI
(opened the file, clicked **Duyệt** on the real `PendingChangeCard`,
confirmed `.mz-ed-slide-text` updated) and independently re-verified the
result by unzipping the real file from disk with plain `JSZip` (not
`pptx-engine`'s own reader) to confirm the real `ppt/slides/slide1.xml`
literally contains the new text and not the old — a check that doesn't rely
on genoffice's own parser to prove genoffice's own writer worked. Both
passed; both disposable specs and the scratch fixture deleted immediately
after use, confirmed via `git status --porcelain`.

No stale/wrong test found this round; no new permanent spec file added (my
own verification used disposable files by design). Full detail in
`docs/TEST_RESULTS.md`'s "Phase 5 (restarted) — Round 6 (Gwen) — official
test run" section. Hands off to Peter and the coordinator; next step per the
standing cycle is a fresh Kathy rescore (no UI/design-governed surface
changed this round, so not expected to move the 80.14/100 score, but hers
to confirm).

### Round 5 (Gwen, official)

Confirmed Round 4's own baseline directly from `docs/TEST_RESULTS.md`
(233/233, 162 unit + 71 e2e) before running anything. `typecheck`/`lint`
green (3 configs / 0 warnings) — confirms Peter's 5 interrupted-pass
errors (undefined `AlignIcon`, 2 narrowing errors) are gone. `npm test`
**162/162 (100%)**, unchanged from Round 4 (no unit-level files touched
this round). Clean rebuild (`rm -rf .vite out && npm run package`) hit one
real environmental obstacle: the `C:` system drive (Electron
Forge/Packager's temp staging drive, independent of this repo's own `D:`
drive) had only ~175MB free, failing the packaging step outright
(`os error 112`); found and deleted 181.4MB of stale debris left in
`C:\Users\Admin\AppData\Local\Temp\electron-packager` by that same failed
attempt (nothing under the repo, nothing else touched), which let the
very next `npm run package` attempt succeed clean. `.vite/build/db/
migrations/` reconfirmed present; genoffice's vendored engines reconfirmed
inlined into `main.cjs` by the Rolldown bundler (unchanged bundling
config, not at new risk this round). `npm run e2e`, run twice off that one
rebuild — **71/71 (100%) both runs**, no flakiness, unchanged from Round 4
(no e2e files added this round, matching Peter's own disclosure that this
round only touched renderer JSX/CSS). Individually re-confirmed the 3
spec files Peter named as his own sanity check are present and green in
both full runs, including `editor-pending-change-card.spec.ts`'s
pre-existing `.mz-ed-bulk-bar` text/visibility assertions (still pass
after the footer→inline-annotation CSS restyle). **Combined `test`+`e2e`:
233/233 (100%)** — flat vs. Round 4's 233/233, zero regressions anywhere.
No stale/wrong test found this round (nothing needed the narrow
correction exception); no new spec file added (this round's new UI
surface is already exercised, at the class-name/text-content level, by
the pre-existing bulk-bar and direct-edit-save specs). Per the quality
gate's own "flat-at-ceiling acceptable" exception, **the gate is met** —
the suite was already at 100% and stayed there with no regressions. One
coverage note (not a failure) for the next round to weigh: the new
secondary-toolbar controls (font/size selects, 2 style presets, 3
alignment buttons, 4 group-button placeholders) have no e2e assertions of
their own yet, only indirect coverage via the pre-existing specs not
breaking. Full detail in `docs/TEST_RESULTS.md`'s "Phase 5 (restarted) —
Round 5 (Gwen) — official test run" section. Hands off to Peter and the
coordinator; next step per the standing cycle is Kathy's Round 3 rescore
against the 80/100 gate (ceiling 83.39/100).

**Round 3 (Kathy) rescore — done:** re-verified live, not merely trusted
from Peter's own self-report, whether Round 5 actually closed the two
items I named highest-leverage in Round 2 (bulk-bar placement, secondary
format toolbar). Wrote my own disposable Playwright spec (deleted after
use) that seeded a real `review_card` message matching a pending
`change_set`'s `taskId` — a scenario the pre-existing test suite never
actually constructs (its specs seed no `message` row, so the bulk bar only
ever renders via the thread-end fallback there, not proof of real nesting)
— and confirmed: the bulk bar genuinely nests inside that specific
message's own chat bubble (not a sibling footer, not a different message),
and the secondary toolbar (4 group buttons, 2 font/size selects, 2 style
presets, 3 alignment buttons) renders in full, correctly disabled, during
a pending-review state with a real floating `PendingChangeCard` visible at
the same time. Confirmed via a file-mtime sweep that only
`EditorScreen.tsx`/`editor.css` changed since my own Round 2 rescore, so
every other screen is correctly held flat. **Score: 80.14/100 — gate
(80/100) MET, by 0.14 points** (item 15 Editors: 5.65→6.05, +0.40; every
other screen flat). Flagged explicitly that this is a thin, marginal pass
(the exact partial-credit judgment call for item 15 plausibly ranges
79.99–80.29) rather than a comfortable one, and that real headroom remains
(inert non-Home ribbon tabs, 2 newly-found minor layout nits, plus the
already-known `pdf2docx`/`.pptx`-write/undo-pre-confirmation-UX gaps) —
named a 7-item optional priority list for further polish, though none of
it is required by the gate itself. Full detail in `docs/TEST_RESULTS.md`'s
"Phase 5 (restarted) — Round 3 (Kathy) — rescore" section. **This is Round
3 of the Kathy sub-loop's own 5-round cap; 2 rounds remain if the
coordinator/user want Peter to keep closing headroom before Phase 6
starts, but none are required by the gate, which is now met.**
