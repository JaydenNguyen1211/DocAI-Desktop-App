# Mazentas AI Workspace — Test Case Catalog

Maintained by Gwen (the Peter↔Gwen implementation loop, see `CLAUDE.md`'s
successor rule in `docs/IMPLEMENTATION_PLAN.md`'s header). Source of truth:
`docs/SPEC.md` (sections cited below) and the design artifact
`e2639a67-7a36-415e-a69b-cfaf6db7368b`
(https://claude.ai/artifact/UxRGCGxYcKzye7vjciae8i).

**Status legend:** `Implemented` — a real spec file exists at the path named
and is passing as of the round noted. `Planned` — catalog entry exists, no
spec file yet; the path named is where it will live once written. IDs are
stable once assigned — never renumbered, even if a planned test turns out
unnecessary (mark `Dropped` with a reason instead of deleting the row).

**As of Round 2 (2026-12-07):** only Phase 1 is implemented. Every entry
below tagged `Phase 1` is `Implemented` and passing (see
`docs/IMPLEMENTATION_PLAN.md`'s loop log). Everything tagged `Phase 2`
onward is `Planned` — written now, ahead of Peter's Phase 2 round, so his
next round has a concrete test list to build against rather than re-deriving
one from SPEC.md §12 cold. Phases 3–8 are sketched at the granularity SPEC.md
§4/§5/§7/§9 already supports; expect these rows to get more specific (exact
assertions, exact fixture files) once each phase's services exist — that
refinement is this catalog's own ongoing maintenance, not a one-time pass.

**As of Round 3 (2026-12-08):** Phase 2 is now `Implemented` — Peter wrote
real spec files at every path this catalog named for TC-UNIT-007–011,
TC-FLOW-002/003/010, TC-EC-23, TC-EC-25-26, and Gwen's official run (not
Peter's own sanity numbers) confirms all of them green; see the updated
entries below and `docs/IMPLEMENTATION_PLAN.md`'s Round 3 loop-log row.
Gwen also added one net-new file this round, `tests/unit/ipc-contract-phase2.spec.ts`,
to close a real gap: TC-SEC-004 names `tests/unit/ipc-contract.spec.ts` as
"extend as each `ipc/*.ts` lands," but Phase 2's `ipc/auth.ts`/`ipc/settings.ts`
had no such coverage yet and editing that existing file is against the
hard "never edit an existing spec file" rule — a sibling file covers the
same pattern for both new handler modules instead.

**As of Round 4 (2026-12-08):** Phase 3 is now `Implemented` — Peter wrote
real spec files at every path this catalog named for TC-UNIT-012–015,
TC-FLOW-004–006/012/013/016/017, TC-EC-09-11, TC-EC-17, and Gwen's official
run confirms all of them green (`npm test` 65/65, `npm run e2e` 21/21, run
twice, no flakiness); see the updated entries below and
`docs/IMPLEMENTATION_PLAN.md`'s Round 4 loop-log row. Gwen made one
correction this round (not a new file): `tests/unit/mock-gateway.spec.ts`'s
"every unimplemented route answers 501" assertion had gone stale now that
Phase 3 turns `/kho` into a real 200 route — fixed as the deliberate, narrow
exception to the "new file only" rule (see TC-UNIT-002's entry above for the
detail).

**As of Round 5 (2026-12-08, the loop's last round):** Phase 4 is now
`Implemented` — Peter wrote real spec files at every path this catalog named
for TC-UNIT-016–021 and TC-FLOW-007/TC-EC-10, and Gwen's official run
confirms all of them green: `npm run typecheck`/`npm run lint` green (3
configs / 0 warnings); `npm test` **104/104 (100%)**, run once (deterministic,
no flakiness expected in Vitest); `npm run e2e`, clean rebuild (`rm -rf .vite
out && npm run package`, one `@electron/get fetch failed` retry — same known
environmental flakiness every prior round has hit, succeeded on retry with
zero code changes), run **twice** — **29/29 (100%) both runs, no flakiness**.
**Combined `test`+`e2e`: 133/133 (100%)**, up from Round 4's 90/90 — see the
Round 5 loop-log row in `docs/IMPLEMENTATION_PLAN.md` for the full delta
accounting. No correction to any existing spec file was needed this round.
Gwen specifically re-verified, by reading `src/main/services/chat-service.ts`
and `tests/unit/chat-service.spec.ts` directly (not just re-running them),
Peter's claim that the untouched Phase 3 test still passes for the right
reason: `chat-service.spec.ts` constructs `ChatService` with exactly 3
constructor arguments everywhere, so the optional 4th `agentRuntime?`
parameter is `undefined` in every test, which means `send()`'s
`if (this.agentRuntime && ...)` guard is `false` and the `setImmediate` call
is never reached at all — this is a structural guarantee, not a timing
coincidence that happens not to fire before the test's assertions run. No
fix needed. All Phase 4 entries below are updated accordingly; Phase 5
onward remains `Planned`.

**Catalog-maintenance pass (2026-12-11, not a numbered Peter→Gwen→Kathy
round):** dispatched by the coordinator after a direct-code-reading
investigation into Word/Excel/PowerPoint/PDF editing's real state in Phase 5
(restarted) — Kathy's Phase 5 fidelity gate is already met (80.14/100, see
`docs/IMPLEMENTATION_PLAN.md`'s Phase 5 (restarted) Round 4 Kathy rescore),
but this catalog's own Phase 5 section below still reads as entirely
`Planned`/stale against that real progress (flagged explicitly, not silently
left — see the note at the top of §Phase 5's unit/flow sections below; a
full Phase 5 catalog refresh reconciling every entry against
`docs/IMPLEMENTATION_PLAN.md`'s actual Round 1–6 history is still
outstanding and NOT done in this pass, which was scoped narrowly to the
items below by the coordinator's own dispatch). Added this pass, all
independently re-verified by reading the real code (not trusting any
self-report) before writing anything:
- **TC-UNIT-033** — a new, currently-**red** regression test proving a real,
  confirmed, unfixed bug: the real `propose_edit` tool-call shape
  `src/main/gateway/mock-llm-routes.ts` actually emits (`{fileId, summary}`,
  never an `ops` field) survives unchanged through `src/main/agents/tools.ts`'s
  real `propose_edit` case into `FileService.acceptChangeSet()`, which
  expects `{summary, ops}` — `parsed.ops` is `undefined`, every file-kind
  branch throws, the error is swallowed, and the `change_set` is marked
  `accepted` while the file's real bytes never change. **Every chat-driven
  "AI sửa file, sếp Duyệt" flow today silently no-ops for Word, Excel, and
  PowerPoint alike.** New EC code **EC-47** (below) names this officially;
  it is not yet in `docs/SPEC.md` §9's literal 46-row table — flagged for
  Huy/the coordinator to add there.
- **TC-FLOW-020/021** — Word ribbon: explicit per-control rows for the 6 real,
  wired controls (Bold/Italic/Underline/font-family/font-size/3-button
  alignment) and the 7 (not 6 — one more found this pass, the bullet-list
  button, see TC-FLOW-021's own note) inert/`disabled` placeholder controls,
  so a future round that wires one of them doesn't silently also need to
  update a dozen other things undetected.
- **TC-FLOW-022/023** — Excel direct cell editing and PowerPoint direct
  element editing: confirmed, via `grep`, that **no editing UI exists at all**
  for either (`renderContent()` only ever produces a static read-only
  `<table>`/text list) — named as explicit "not yet buildable, feature
  doesn't exist" catalog rows rather than silently omitted, so Phase 5's
  eventual direct-edit work for these two (if/when scoped) has a named slot
  to fill.
- **TC-FLOW-024** — PDF is read-only **by design**, not a gap: `isEditableSurface`
  only ever matches `content.kind === 'paragraphs'`, which a `'pdf'`-kind file
  never is. Named explicitly so it isn't later mistaken for missing coverage.

**Catalog-maintenance pass 2 (2026-12-11, dedicated reconciliation, same day as
the pass above):** per the coordinator's dispatch, did the full line-by-line
Phase 5 reconciliation the pass above explicitly deferred — read
`docs/TEST_RESULTS.md`'s entire "Phase 5 (restarted) — Round 1" through
"Round 6" Peter/Gwen history (plus the discarded, superseded Round 1/2
minimal-footprint section for contrast) and cross-checked every claim against
the real files on disk (`tests/unit/*.spec.ts`, `tests/e2e/*.spec.ts`, and the
actual service code in `src/main/services/file-service.ts`/`folder-service.ts`)
before writing anything — no test file was touched, only this catalog. Net
result: most of Phase 5's unit/flow rows below are corrected from stale
`Planned`/wrong-filename entries to their real, verified state. Two
**genuine, significant test-coverage gaps** found that are worth flagging
ahead of the per-row detail: `FileService.listVersions()`/`restoreVersion()`/
`undoTask()`/`findDependentTasks()` (the 30-day retention + restore + undo +
EC-44 dependent-task-warning logic, real code in `file-service.ts`, real
`VERSION_RETENTION_MS` constant, **already wired to a real UI** — the
"Lưu & lịch sử" dialog's "Khôi phục"/"Hoàn tác" buttons, confirmed by reading
`EditorScreen.tsx` lines ~695-701/975-990 and `vi.json`'s `editor.restore*`/
`editor.undo*` keys directly) and `FileService.openFile()`'s real
hash/mtime-based `externallyModified` detection (also real code, also
already wired to a real UI banner — `.mz-ed-banner`/
`editor.externallyModifiedBanner`, confirmed the same way) — **have zero
test coverage anywhere in the repo** (confirmed via `Grep` for
`listVersions|restoreVersion|undoTask|findDependentTasks|externallyModified`
across `tests/`: zero hits for the first four symbols, and the fifth only
appears in app source, never in a test file). These aren't stub features
masquerading as done — they're genuinely built and boss-reachable, just
never exercised by any automated test. Flagging as the clearest priority
candidates for Gwen's next loop round's new-coverage authoring (see
TC-UNIT-023/025/026 below for the per-row detail). Separately, one dead-code
finding, not a coverage gap: `FileService.resolveSafePath()` (the real
path-traversal + symlink-escape guard, `file-service.ts` lines ~384-403,
confirmed fully implemented — root-containment check plus a
`fs.realpathSync` symlink re-check) is **never called from anywhere else in
`file-service.ts`** — confirmed via `Grep` for its own name, one hit (the
definition itself). `registerFile()`/`openFile()`/`renameFile()` never route
through it; `renameFile()` instead calls a different, narrower
`assertSafeSegmentName()` guard against the new name only (confirmed real,
rejects path separators in a rename target), and folder listing is a plain
unconstrained `fs.readdirSync` scan rooted at the boss's own chosen folder
(never fed attacker-controlled input). Not calling this out as broken
behavior (nothing in the app currently accepts an arbitrary untrusted path
that would need it), but it is dead code with zero test coverage sitting
behind a function name that reads as "the" security guard — worth Peter's
attention so it's either wired to something or removed, not left as an
unused, false sense of coverage. None of this was fixed here, per this
pass's own scope (documentation only).

## 1. Unit tests (Vitest, `tests/unit/*`)

One entry per service/module per SPEC.md §3–§4, plus §8's cost formula and
§7's AgentRuntime checks.

### Phase 1 — implemented

### TC-UNIT-001 — openDatabase: schema, idempotency, pre-migration backup (maps to: Phase 1, §5, §11)
- **Preconditions:** none; uses a fresh temp directory per test.
- **Steps:** 1. `openDatabase(tmpPath).migrate()` on a path with no existing
  file. 2. Inspect `sqlite_master` for all 15 table names. 3. Re-open the same
  path and call `migrate()` again. 4. Re-open a third time after a prior
  migrate and call `migrate()` once more.
- **Expected result:** all 15 tables from `src/db/schema.ts` exist; a second
  `migrate()` on an already-migrated DB does not throw; a `<dbPath>.bak` file
  exists after the second open's `migrate()` runs (pre-migration backup per
  §11).
- **Spec file:** `tests/unit/db-migration.spec.ts` — **Implemented**, 3/3 passing.

### TC-UNIT-002 — Mock Gateway: health check, 501 stubs, port release, client wrapper (maps to: Phase 1, §3, §11)
- **Preconditions:** none.
- **Steps:** 1. `startMockGateway()`, GET `/health`. 2. GET each of `/auth`,
  `/wallet`, `/llm/stream`, `/prices` (bare, no sub-path). 3. `close()`, start
  a second server on the same port. 4. `gatewayClient(url).health()` before
  and after `close()`.
- **Expected result:** `/health` → 200 `{ok:true}`; every route still stubbed
  at this point → 501; `close()` frees the port for immediate reuse;
  `health()` reflects server up/down.
- **Spec file:** `tests/unit/mock-gateway.spec.ts` — **Implemented**, 4/4
  passing. **Corrected Round 4 (Gwen):** the "unimplemented route" list used
  to include `/kho`; Phase 3 turned `GET /kho` into a real 200 route
  (`src/main/gateway/mock-kho-routes.ts`, per SPEC.md §12 row 3's "Xong khi"),
  which made that one assertion stale, not a regression — confirmed by
  reading `mock-server.ts`/`mock-kho-routes.ts` before touching anything.
  Removed `/kho` from this test's list (one line) under Gwen's narrow
  "correct a genuinely wrong existing test" exception; `/kho`'s real 200
  behavior is covered instead by `tests/unit/kho-service.spec.ts` (TC-UNIT-014/015)
  and `tests/e2e/team-kho.spec.ts`. `/auth` stays in this list deliberately —
  only `/auth/*` sub-routes are implemented; the bare `/auth` path itself is
  still a genuine 501 stub.

### TC-UNIT-003 — IPC channel contract: no duplicate names, sender-frame check (maps to: Phase 1, §10)
- **Preconditions:** none.
- **Steps:** 1. Enumerate every string constant in `ipc-channels.ts`, assert
  no duplicates. 2. Call `registerAppIpc` with a fake `ipcMain`/window, invoke
  a handler with a `senderFrame` that is not the main window's frame.
- **Expected result:** no duplicate channel names; a mismatched
  `senderFrame` is rejected, never silently served.
- **Spec file:** `tests/unit/ipc-contract.spec.ts` — **Implemented**.

### TC-UNIT-004 — CSP: default-src self, connect-src scoped to Gateway, header injection (maps to: Phase 1, §10)
- **Preconditions:** none.
- **Steps:** 1. `buildContentSecurityPolicy(gatewayOrigin)`, assert directives.
  2. `applyContentSecurityPolicy(fakeSession, origin)`, simulate
  `onHeadersReceived`, assert the CSP header is injected without clobbering
  existing headers.
- **Expected result:** `default-src 'self'`, `connect-src 'self' <gateway>`,
  `object-src 'none'`, `frame-ancestors 'none'`; no `fonts.googleapis.com`/
  `fonts.gstatic.com` anywhere in the policy.
- **Spec file:** `tests/unit/csp.spec.ts` — **Implemented**, 3/3 passing.

### TC-UNIT-005 — Secure window options + preload path resolution (maps to: Phase 1, §10)
- **Preconditions:** none.
- **Steps:** 1. `createSecureWindowOptions()`, assert every §10 flag.
  2. `resolvePreloadPath()` (no-arg signature, Round 2), assert it resolves
  relative to the bundle's own directory, not `app.getAppPath()`.
- **Expected result:** `contextIsolation:true, nodeIntegration:false,
  sandbox:true, webSecurity:true`; preload path resolves correctly under the
  bundled (`.vite/build`) layout.
- **Spec file:** `tests/unit/window-config.spec.ts` — **Implemented**, updated
  Round 2 for the no-arg signature change; 3/3 passing.

### TC-UNIT-006 — Navigation guard: deny new-window/navigate except allow-list (maps to: Phase 1, §10)
- **Preconditions:** none.
- **Steps:** 1. `installNavigationGuard(fakeWindow, allowList)`. 2. Fire
  `will-navigate`/`new-window`/`setWindowOpenHandler` events for an
  allow-listed origin and a non-allow-listed one.
- **Expected result:** non-allow-listed navigation/new-window is prevented;
  allow-listed external links are permitted (via `shell.openExternal` hook).
- **Spec file:** `tests/unit/navigation-guard.spec.ts` — **Implemented**, 4/4 passing.

### Phase 2 — implemented (Round 3) (Tài khoản: AuthService, Settings)

### TC-UNIT-007 — AuthService.login: credential check, session token storage (maps to: Phase 2, E1, §10)
- **Preconditions:** mock Gateway running, `/auth` login route implemented.
- **Steps:** 1. Call `AuthService.login(email, password)` with valid creds
  against the mock Gateway. 2. Call with invalid creds.
- **Expected result:** valid creds return a session; token is persisted via
  `safeStorage`, never written to disk/log in plaintext (§10). Invalid creds
  return a typed error, no session stored.
- **Spec file:** `tests/unit/auth-service.spec.ts` — **Implemented** (Round
  3, Gwen's official run), 3/3 passing (also covers the 5-attempt lockout
  per design frame 1.4, beyond the catalog's original two steps).

### TC-UNIT-008 — AuthService.signup + activation (maps to: Phase 2, E1 (1.1–1.6))
- **Preconditions:** mock Gateway `/auth` signup/activate routes implemented.
- **Steps:** 1. Signup with new email. 2. Activate with the code the mock
  Gateway issues. 3. Attempt signup with an already-registered email.
- **Expected result:** signup creates a pending account; correct activation
  code completes it; duplicate-email signup returns a clear, user-safe error.
- **Spec file:** `tests/unit/auth-service.spec.ts` — **Implemented** (Round
  3), 3/3 passing (also covers wrong/expired activation code).

### TC-UNIT-009 — AuthService.forgotPassword 3-step flow + resend cooldown (maps to: Phase 2, E1 (1.7–1.9), EC-25, EC-26)
- **Preconditions:** mock Gateway forgot-password routes implemented.
- **Steps:** 1. Request reset for a registered email → expect code-sent state.
  2. Request reset for an unregistered email → expect the same neutral
  response (no account-existence leak). 3. Call "resend code" before the
  cooldown expires. 4. Submit correct code + new password.
- **Expected result:** identical neutral wording for both registered and
  unregistered email (per EC-25/26's "câu trung tính"); resend is blocked
  until the countdown in the UI elapses; correct code+password completes the
  reset.
- **Spec file:** `tests/unit/auth-service.spec.ts` — **Implemented** (Round
  3), 2/2 passing.

### TC-UNIT-010 — AuthService.changePassword requires current password (maps to: Phase 2, E12 (12.3), EC-23)
- **Preconditions:** logged-in session.
- **Steps:** 1. Call `changePassword(wrongOld, new)`. 2. Call
  `changePassword(correctOld, new)`.
- **Expected result:** wrong old password is rejected without changing
  anything; correct old password succeeds.
- **Spec file:** `tests/unit/auth-service.spec.ts` — **Implemented** (Round
  3), 3/3 passing (also covers the not-logged-in case).

### TC-UNIT-011 — Settings persistence: language, default folder, privacy toggle (maps to: Phase 2, E12 (12.1), EC-27, EC-29, EC-37)
- **Preconditions:** DB open.
- **Steps:** 1. Write each setting key via the settings IPC/service.
  2. Read back after a fresh `openDatabase()` on the same path.
- **Expected result:** `setting` table round-trips every key; changing the
  default folder while a task is running does not alter that task's
  in-flight folder (EC-37 — asserted at the service layer here; the
  end-to-end task-continuity half is TC-EC-37).
- **Spec file:** `tests/unit/settings-service.spec.ts` — **Implemented**
  (Round 3), 3/3 passing. **Note:** the EC-37 "default folder change mid-task"
  half of the expected result is NOT exercised yet — `TaskQueue` doesn't
  exist until Phase 4, so there is no in-flight task to assert against; only
  the plain round-trip (defaults, write-then-reopen, independent keys) is
  covered so far. Not a defect this round (Peter flagged the same gap), but
  flagging so Phase 4/7 doesn't assume EC-37 is fully closed by this entry.

### Phase 3 — implemented (Round 4) (Chat, Đội, Kho)

### TC-UNIT-012 — ChatService.sendMessage persistence (maps to: Phase 3, E4–E6, §5)
- **Preconditions:** DB open, one team channel + one DM channel seeded.
- **Steps:** send a text message to each channel kind.
- **Expected result:** `message` row created with correct `channel_id`,
  `author`, `kind`, `body_json`.
- **Spec file:** `tests/unit/chat-service.spec.ts` — **Implemented** (Round
  4, Gwen's official run), part of the file's 6/6 passing (shared with
  TC-UNIT-013 below). **Note:** actual coverage is `listChannels` (team
  channel always first, then Mazen DM) rather than a direct insert-and-assert
  on `message` row shape; `ChatService.send()` itself is a documented stub
  per `docs/IMPLEMENTATION_PLAN.md`'s Round 4 writeup (synthesizes one canned
  acknowledgement, no real task/cost side effects yet — that's Phase 4's
  `AgentRuntime`), so the `body_json`/full persistence shape this entry
  originally specified will be more fully exercised once Phase 4 replaces
  `send()`'s internals. **Correction, Round 5:** this forward-looking
  prediction did not hold exactly as written — Phase 4 deliberately did
  **not** replace `send()`'s internals; it kept the Phase 3 stub
  byte-for-byte unchanged and layered `AgentRuntime` underneath it via an
  optional 4th constructor argument + `setImmediate` deferral (see
  `docs/IMPLEMENTATION_PLAN.md`'s Phase 4 reuse notes and
  `tests/unit/agent-runtime.spec.ts`/`tests/e2e/review-card.spec.ts` for the
  real task/cost/review-card side effects, which now happen out-of-band from
  `send()`'s own synchronous return rather than inside it). This file's own
  6/6 remains exactly as Round 4 left it, unedited.

### TC-UNIT-013 — `@` mention resolution and Kho suggestion fallback (maps to: Phase 3, §7, EC-09, EC-11)
- **Preconditions:** team has 2 staff installed; Kho has ≥1 package not installed.
- **Steps:** 1. Send `@<existing-staff-name> ...`. 2. Send `@<name-not-in-team> ...`.
  3. Send a message naming no one, ambiguous enough that no staff fits.
- **Expected result:** case 1 assigns directly to that staff; case 2/3
  returns a Mazen suggestion drawn from Kho packages, never a silent no-op or
  a crash.
- **Spec file:** `tests/unit/chat-service.spec.ts` — **Implemented** (Round
  4), 6/6 passing total: DM acknowledgement, team-channel `@mention` routing
  to the mentioned staff (design S2), EC-09/EC-11 Kho-suggestion fallback
  (including "does not suggest an already-installed package"), and a
  plain-no-mention message correctly getting no synthesized reply.

### TC-UNIT-014 — KhoService.install + already-in-team short-circuit (maps to: Phase 3, Kho K1, EC-17)
- **Preconditions:** mock Gateway `/kho` list implemented.
- **Steps:** 1. Install a package not yet on the team. 2. Attempt to install
  the same package again.
- **Expected result:** first install creates a `staff` row with
  `kho_package_id`/`package_version` set; second attempt returns an
  "already in team" result (not a duplicate staff row), matching the design's
  "Đã trong đội · Mở chat" card.
- **Spec file:** `tests/unit/kho-service.spec.ts` — **Implemented** (Round
  4), part of the file's 7/7 passing: install creates a `staff` row + a DM
  channel + a `system_notice`; a custom "Tên trong đội" name is honored
  (design frame K3); EC-17 — re-installing the same package short-circuits
  instead of duplicating the `staff` row.

### TC-UNIT-015 — KhoService list/detail read-through from mock Gateway (maps to: Phase 3, Kho K2/K3)
- **Preconditions:** mock Gateway `/kho` list+detail implemented.
- **Steps:** list all packages; fetch one detail.
- **Expected result:** shape matches what `/kho/:id`'s screen needs (profile
  fields per §5/§6: field, lương, thầy chuyên môn, quyền, sổ tay).
- **Spec file:** `tests/unit/kho-service.spec.ts` — **Implemented** (Round
  4), 7/7 passing total (shared with TC-UNIT-014): `list()` returns the full
  catalog cross-referenced against the local `staff` table (installed
  packages flagged, per EC-17's "Đã trong đội" chip need), `detail()` returns
  a single package by id and `null` for an unknown id.

### Phase 4 — implemented (Round 5) (Agent)

### TC-UNIT-016 — AgentRuntime tool-permission enforcement is server-side, not model-trusted (maps to: Phase 4, §7)
- **Preconditions:** a fake tool-call requesting `propose_edit`/`create_file`
  on a file the calling staff was not granted.
- **Steps:** invoke the tool-dispatch layer directly with an unauthorized
  file target.
- **Expected result:** rejected before any write path executes, regardless of
  what the model "asked for" — permission check happens in main process per
  §7's "kiểm tra quyền ở main process, không tin mô hình".
- **Spec file:** `tests/unit/agent-runtime.spec.ts` — **Implemented** (Round
  5, Gwen's official run), 2/2 passing: `executeTool('propose_edit', ...)`
  is rejected (no `change_set` row written) when the file id is not in the
  caller-supplied `grantedFileIds` set, and allowed once it is. Confirmed by
  reading `src/main/agents/tools.ts` directly — the check happens inside
  `executeTool()` itself (main process), before any `db.insert(changeSet)`
  call, not inside the mock Gateway script.

### TC-UNIT-017 — Mazen task-splitting creates correctly-linked child tasks (maps to: Phase 4, §3, §5, §7)
- **Preconditions:** a boss message assigning multi-step work with no `@`.
- **Steps:** feed the message to Mazen's split logic.
- **Expected result:** one or more `task` rows created with correct
  `parent_task_id`, `assignee_staff_id`, `step_index`; cost pre-estimated
  before any task is marked `queued` (ties to TC-UNIT-021).
- **Spec file:** `tests/unit/agent-runtime.spec.ts` — **Implemented** (Round
  5), 3/3 passing, part of the file's 7/7 total (shared with TC-UNIT-016/021
  + 1 happy-path integration test): a single `@mention` creates one
  standalone `task` row with `parentTaskId: null` and `costMicro` already
  set before the row reaches `queued`; a multi-mention message creates a
  Mazen coordination parent (status `done`, no chat message of its own, per
  this phase's own scope note) with real children correctly
  `parentTaskId`-linked to it; a DM message is always a single task with no
  parent. **Note:** the catalog's original precondition ("multi-step work
  with no `@`") describes a slightly different trigger than what's actually
  tested — all three cases here are `@mention`/DM-driven, not a no-`@`
  multi-step message; Mazen "splitting a single message into steps" in the
  no-`@` sense isn't exercised by this phase (only multi-*assignee* splitting
  is), which matches §12 row 4's literal "Xong khi" (one Excel task to review)
  rather than a broader step-splitting feature — flagging so a later phase
  doesn't assume no-`@` step-splitting is already proven here.

### TC-UNIT-018 — TaskQueue ordering and per-file serialization (maps to: Phase 4, §3)
- **Preconditions:** two tasks targeting the same file, one targeting a
  different file.
- **Steps:** enqueue all three, dequeue in order.
- **Expected result:** same-file tasks run strictly sequentially; the
  different-file task is free to interleave.
- **Spec file:** `tests/unit/task-queue.spec.ts` — **Implemented** (Round 5),
  4/4 passing: same-file tasks (A, B) are strictly serialized in enqueue
  order (B never starts until A's `run()` resolves); a different-file task
  (C) finishes entirely while A still holds its own file's lock, i.e. is
  never queued behind an unrelated file; the file lock is released even when
  `run()` throws, so a later same-file task is never stuck forever; a task
  with `fileId: null` never waits on anything.

### TC-UNIT-019 — FileLock acquire/release/queue + 10-minute-held prompt (maps to: Phase 4, §9 general rule 4, EC-34)
- **Preconditions:** file locked by task A; task B requests the same file.
- **Steps:** 1. B's request queues behind A. 2. A releases → B is promoted.
  3. Simulate A holding past 10 minutes.
- **Expected result:** B never jumps the queue; past 10 minutes, Mazen
  surfaces a "đề xuất nhả" prompt to the boss — the lock is never
  auto-released without that prompt (per general rule 4: "không tự nhả").
- **Spec file:** `tests/unit/file-lock.spec.ts` — **Implemented** (Round 5),
  5/5 passing: immediate grant when free; a second and third task (B, C)
  queue strictly in enqueue order behind the holder and are promoted one at
  a time on release, with C never jumping ahead of B; a lock on one file
  never blocks a different file; using an injectable clock, `checkStalled()`
  reports a lock held past `STALE_LOCK_MS` (10 minutes) without releasing
  it — confirmed the lock is still held by the same task afterward
  ("không tự nhả"); `release()` by a non-holder is a no-op. **Note, carried
  from `docs/IMPLEMENTATION_PLAN.md`'s own Phase 4 cross-phase-dependencies
  flag, not new this round:** `checkStalled()`'s result is unit-proven here,
  but nothing in the app calls it on a timer yet, and there is no boss-facing
  "đề xuất nhả" UI surfacing a stuck lock — the catalog's own "Expected
  result" line (Mazen surfacing a prompt) is **only half-exercised**: the
  detection half is proven, the surfacing half is not. This is a real,
  acknowledged gap for whichever phase (likely 7) finishes §9 general rule
  4's full behavior — not a defect in this round's test or code, since it's
  outside Phase 4's own "Xong khi."

### TC-UNIT-020 — Cost-calculation formula (maps to: Phase 4/6, §8)
- **Preconditions:** none (pure function test).
- **Steps:** compute cost for several `(tokens_in, tokens_out, provider,
  tier)` combinations against §8's price table.
- **Expected result:** `cost_micro = round(tokens_in * price_in_micro/1e6 +
  tokens_out * price_out_micro/1e6)` exactly, integer micro-USD, no float
  drift — verify against at least one value per row of §8's 12-row price
  table.
- **Spec file:** `tests/unit/cost-calculation.spec.ts` — **Implemented**
  (Round 5), 15/15 passing (12 via `it.each(DEFAULT_PRICE_TABLE)`, one per
  price row, + 3 standalone): every one of §8's 12 `(provider, tier)` rows
  computes an exact integer micro-USD cost; a separate case confirms rounding
  to the nearest integer rather than float drift; an unknown provider/tier
  combination throws rather than silently returning 0;
  `estimateTokensForText()` scales with text length and never returns a
  zero-ish floor. Gwen independently cross-checked `src/shared/prices.ts`'s
  12 rows and their in/out micro-USD values against SPEC.md §8's literal
  price table (e.g. `CL · Haiku` 0,10/0,50 → `100_000`/`500_000` micro-USD) —
  exact match, no transcription error found.

### TC-UNIT-021 — Pre-assignment wallet-sufficiency check (maps to: Phase 4/6, §7, §8, EC-05)
- **Preconditions:** wallet balance set below an estimated task cost.
- **Steps:** attempt to assign a new task.
- **Expected result:** Mazen does not assign; boss is offered "Nạp tiền ↗" /
  "Để sau" (14.6) instead of the task silently queuing.
- **Spec file:** `tests/unit/agent-runtime.spec.ts` — **Implemented** (Round
  5), 1/1 passing, part of the file's 7/7 total: with the wallet drained to
  0, `AgentRuntime.handleBossMessage()` creates **zero** `task` rows (not a
  created-then-cancelled task) and never calls the (intentionally
  exception-throwing, in this test) Gateway client at all; instead it pushes
  exactly one `choice` message with `choiceKind: 'wallet_insufficient'`
  carrying the actual balance (0) and the estimated cost — this is the
  "Nạp tiền ↗ / Để sau" choice surfaced to the boss (EC-05). The same file's
  7th test (not separately catalogued, an integration happy-path proving
  §12 row 4's literal "Xong khi") drives a DM request all the way to a
  `needs_review` `review_card` and then approves it — the fast,
  deterministic unit-level companion to `tests/e2e/review-card.spec.ts`.

### Phase 5 — mixed: partially implemented, reconciled 2026-12-11 (File/editor)

### TC-UNIT-022 — FileService path traversal / symlink-escape rejection (maps to: Phase 5, §10, EC-common security)
- **Preconditions:** working folder fixed; a symlink inside it points outside.
- **Steps:** 1. request read/write with a `..`-containing relative path.
  2. request a path that resolves through the symlink to outside the folder.
- **Expected result:** both rejected before any fs call touches the resolved
  outside path.
- **Spec file:** `tests/unit/file-service.spec.ts` — still **Planned**, no
  test file exists. **Status note (2026-12-11 reconciliation pass):** the
  guard function itself, `FileService.resolveSafePath()`, is real and fully
  implemented (`src/main/services/file-service.ts` lines ~384-403 —
  root-containment check via `path.resolve`/`startsWith`, plus an
  `fs.realpathSync` re-check for the symlink-escape case), but it is
  **dead code** — confirmed via `Grep`, it is never called from
  `registerFile()`/`openFile()`/`renameFile()`/anywhere else in the file.
  Real path inputs today come only from `FolderService`'s own
  `fs.readdirSync` scan of the boss's chosen folder (never attacker-
  controlled) and from `renameFile()`'s own, narrower, real
  `assertSafeSegmentName()` guard (rejects path separators in the new name
  only — a different, smaller check than `resolveSafePath`'s full
  containment logic). Not a confirmed vulnerability (nothing currently
  routes untrusted input through the unused function), but a real,
  disclosed gap: an apparently-complete security guard with zero test
  coverage and zero call sites. Flagged for Peter to either wire it in or
  remove it, not for Gwen to fix here.

### TC-UNIT-023 — External-modification detection via hash/mtime (maps to: Phase 5, EC-04)
- **Preconditions:** a tracked file; modify it outside the app.
- **Steps:** FileService re-checks the file before letting a task write to it.
- **Expected result:** hash/mtime mismatch is detected; result is saved as a
  new version rather than overwriting silently.
- **Spec file:** `tests/unit/file-service.spec.ts` — still **Planned**, no
  test file exists anywhere (confirmed via `Grep` for `externallyModified`
  across `tests/`: zero hits). **Status note (2026-12-11 reconciliation
  pass):** unlike the row above, the feature itself is genuinely **built and
  UI-wired**, not just a planned stub — `FileService.openFile()` (lines
  ~527-528) computes a real sha256 hash on every open and compares it
  against the stored `file.hash`, setting `externallyModified` on the
  returned `FileOpenResult`; `EditorScreen.tsx` (line ~779) renders a real
  `.mz-ed-banner` with the real `vi.json` copy
  (`editor.externallyModifiedBanner`: "File này đã bị sửa ngoài app — thay
  đổi tiếp theo sẽ lưu thành bản mới.") whenever that flag is true. This is
  a priority gap for whoever writes Phase 5's remaining unit coverage —
  the feature is real and reachable by a boss today, it just has no
  automated proof.

### TC-UNIT-024 — change_set track-changes accept/reject → file_version (maps to: Phase 5, §5, §9 rule 3) — **Implemented**
- **Preconditions:** a pending `change_set` for a file.
- **Steps:** 1. accept it. 2. (separately) reject it.
- **Expected result:** accept writes the file and creates a `file_version`
  row; reject writes nothing and leaves the file untouched; file is never
  written outside of an explicit boss approval.
- **Spec file:** **Corrected 2026-12-11 (was stale `Planned`, naming a
  `file-service.spec.ts` file that was never built).** Real coverage exists
  under different filenames, confirmed by reading each directly:
  `tests/unit/file-service-genoffice-engines.spec.ts` — accepting an
  insert+delete `.docx` change_set and a `setCell` `.xlsx` change_set each
  produce a real, re-parseable new file **and** a real `file_version` row
  (`reopened.versions` asserted `toHaveLength(1)` with the correct
  `approvedTaskId`); its 5th test confirms rejecting a change_set never
  touches the real bytes. `tests/unit/file-service-pptx-write.spec.ts`
  (Round 6) proves the same accept-writes/reject-doesn't pair for
  `.pptx`'s `setSlideText` op. Together these cover accept+reject for all
  3 real-engine formats (word/excel/ppt) at the `FileService` layer —
  the row's own "file is never written outside an explicit boss approval"
  half is additionally reinforced by TC-UNIT-033/EC-47 below, which proves
  the inverse failure mode (an approval that *should* write but currently
  silently doesn't, for the real chat-driven `propose_edit` shape
  specifically — a different, narrower bug than anything this row's own
  tests exercise, since they all drive `acceptChangeSet()` via
  `proposeChange()`'s own correctly-shaped `ops`, not the real tool-call
  shape).

### TC-UNIT-025 — file_version 30-day retention + restore (maps to: Phase 5, EC-43, EC-45)
- **Preconditions:** several versions of one file, one older than 30 days.
- **Steps:** query version history; restore an older version.
- **Expected result:** versions beyond 30 days are excluded/pruned per
  policy; restoring keeps the previously-approved version as a copy rather
  than deleting it (EC-43's "giữ bản đã duyệt thành bản sao").
- **Spec file:** `tests/unit/file-service.spec.ts` — still **Planned**, no
  test file exists (confirmed via `Grep` for `listVersions|restoreVersion`
  across `tests/`: zero hits). **Status note (2026-12-11 reconciliation
  pass), same shape as TC-UNIT-023:** the feature is genuinely built, not a
  stub. `file-service.ts` has a real `VERSION_RETENTION_MS = 30 * 24 * 60 *
  60 * 1000` constant (explicitly commented "EC-45 — 30-day retention") plus
  real `listVersions(fileId)`/`restoreVersion(fileId, versionId)` methods,
  and `EditorScreen.tsx`'s "Lưu & lịch sử" dialog has a real, two-step-
  confirm "Khôi phục" button wired to `window.mazentas.file.restoreVersion`
  (line ~695) with real `vi.json` copy (`editor.restore`/`restoreConfirm`).
  Zero automated coverage of any of it — not the retention window, not the
  restore call, not the "keep the superseded version as a copy" behavior.
  A second priority gap alongside TC-UNIT-023's.

### TC-UNIT-026 — Undo surfaces dependent tasks via task_input (maps to: Phase 5, EC-44)
- **Preconditions:** task A wrote file X; task B later read X as input.
- **Steps:** undo task A's result.
- **Expected result:** lookup via `task_input` finds task B as affected; boss
  is asked whether to redo B, not silently left stale.
- **Spec file:** `tests/unit/file-service.spec.ts` — still **Planned**, no
  test file exists (confirmed via `Grep` for
  `undoTask|findDependentTasks` across `tests/`: zero hits). **Status note
  (2026-12-11 reconciliation pass), same shape as TC-UNIT-023/025:** real,
  built, UI-wired code — `file-service.ts`'s real `undoTask(taskId)` calls
  real `findDependentTasks(taskId, fileId)` (a real `task_input` lookup),
  and `EditorScreen.tsx`'s same "Lưu & lịch sử" dialog has a real, two-step-
  confirm "Hoàn tác" button wired to `window.mazentas.file.undoTask` (line
  ~701) that renders a real `.mz-ed-banner` warning
  (`editor.undoDependentWarning`: "Các việc sau có thể bị ảnh hưởng bởi lần
  hoàn tác này: {titles}") listing the affected dependent task titles when
  `undoTask()` returns any. Zero automated coverage anywhere. A third
  priority gap alongside TC-UNIT-023/025's — all three share the exact same
  shape (real feature, real UI, zero tests), confirmed independently for
  each, not a single finding repeated three times by assumption.

**Other real Phase 5 unit coverage that exists but doesn't map cleanly onto
any single row above or below (named here so it isn't silently uncredited):**
`tests/unit/file-service-pending-change-meta.spec.ts` (3 tests, Round 2) —
`ChangeSetDto`'s `task`/`staff` LEFT JOIN correctly degrades to a `null`-safe
"Mazen" fallback for a deputy-run (no human assignee) change_set, feeding
`PendingChangeCard`'s display; `tests/unit/folder-service-create-file-of-kind.spec.ts`
(4 tests, Round 2) — `FolderService.createFileOfKind()`'s real blank
`.docx`/`.xlsx` creation, the disclosed `.pptx` 0-byte-stub fallback, and
duplicate-name rejection, the service-layer half of TC-FLOW-008/014's
"File mới trong {folder}" dialog; `tests/unit/agent-runtime-create-file-real-path.spec.ts`
(3 tests, Round 3) — proves the chat-driven `create_file` tool call writes
real bytes under the boss's real `settings.defaultFolder` (discoverable by
`FolderService.scanDir()`), the fix for the "chat→real-folder" integration
gap Gwen's Round 2 run found. All green per `docs/TEST_RESULTS.md`'s own
Round 2/3 Gwen official-run numbers.

### TC-UNIT-033 — propose_edit ops-shape bug: real tool-call shape into real acceptChangeSet() (maps to: Phase 5, EC-47, §5, §9 general rule 3) — IMPLEMENTED, currently RED
- **ID note:** added in the 2026-12-11 catalog-maintenance pass, after
  Phase 6/7's TC-UNIT-027–032 already claimed the next sequential numbers —
  kept here in the Phase 5 section (where it thematically belongs) rather
  than renumbered, per this catalog's own "IDs stable, never renumbered"
  rule.
- **Preconditions:** a real file (`.docx`/`.xlsx`/`.pptx`) registered with
  `FileService`; a `task` row seeded (FK requirement for `change_set.task_id`).
- **Steps:** 1. Call the real `executeTool('propose_edit', { fileId, summary },
  ctx)` from `src/main/agents/tools.ts` — the exact `args` shape
  `src/main/gateway/mock-llm-routes.ts`'s `/llm/stream` route really emits
  for an existing-file edit (confirmed by reading both files directly; no
  `ops` field is ever sent). 2. Take the resulting real `changeSetId` and
  call the real `FileService.acceptChangeSet(changeSetId)`. 3. Compare the
  file's on-disk bytes before and after, for each of the 3 affected kinds.
- **Expected result (what SHOULD happen once fixed):** approving a real
  AI-proposed edit must change the file's actual on-disk bytes, for Word,
  Excel, and PowerPoint alike — matching §9 general rule 3's "File chỉ ghi
  khi sếp duyệt" (approval implies a real write, not a silent no-op).
- **What actually happens today (the bug):** `acceptChangeSet()` parses
  `opsJson` as `{summary, ops}`, but the real `propose_edit` case in
  `tools.ts` only ever wrote `{summary}` (no `ops` key) — `parsed.ops` is
  `undefined`; `buildDocxSaveBlocks`/the `excel` setCell `.filter()`/the
  `ppt` setSlideText `.filter()` branches all throw a `TypeError` calling
  `.filter()`/array-mapping on `undefined`; the `try/catch` in
  `acceptChangeSet()` (`src/main/services/file-service.ts` ~line 739) swallows
  the error (logs `file.acceptChange.writeFailed`) and falls through to the
  bookkeeping-only branch — `change_set.status` flips to `'accepted'`, a
  `file_version` row is written, but `newBuf` stays `null` so the live file's
  bytes are the untouched original. This is **not** a hand-seeded-DB-row
  artifact — every pre-existing green test that proves the real write
  engines work (`file-service-genoffice-engines.spec.ts`,
  `file-service-pptx-write.spec.ts`, `editor-pending-change-card.spec.ts`,
  etc.) does so via `FileService.proposeChange()` (which *does* serialize a
  real `ops` array) or a hand-seeded `change_set` row with a correctly-shaped
  `ops` array — none of them drive the real `propose_edit` tool-call shape
  through to `acceptChangeSet()`, so none of them were in a position to catch
  this.
- **Spec file:** `tests/unit/propose-edit-ops-shape-bug.spec.ts` —
  **Implemented, 3/3 currently FAILING (red) by design** — one test per file
  kind (word/excel/ppt), each asserting the file's bytes differ before/after
  `acceptChangeSet()`; today they don't, so all 3 fail. This is a deliberate
  regression test documenting Peter's bug, not a broken test to fix here —
  it will go green automatically once Peter fixes the real pipeline (most
  likely either `mock-llm-routes.ts` emitting a real `ops` array, or
  `tools.ts`'s `propose_edit` synthesizing one, or `acceptChangeSet()`
  handling the missing-`ops` case without silently no-oping the write) —
  whichever fix he picks, this test's bytes-changed assertion should hold
  without needing to be rewritten.

### Phase 6 — planned (Wallet)

### TC-UNIT-027 — WalletService: no-negative-balance stop-on-zero (maps to: Phase 6, §8, EC-05, EC-31)
- **Preconditions:** running task(s) whose cost would exceed remaining balance.
- **Steps:** simulate balance reaching 0 mid-task, including with multiple
  concurrent tasks.
- **Expected result:** all affected tasks stop immediately, checkpoint kept,
  balance never goes negative, regardless of how many tasks were running at
  once (EC-31).
- **Spec file:** `tests/unit/wallet-service.spec.ts` (planned).

### TC-UNIT-028 — Monthly limit: block new work, allow ≤10% overrun on in-flight (maps to: Phase 6, EC-14)
- **Preconditions:** staff at/near monthly `monthly_limit_micro`.
- **Steps:** 1. attempt new assignment at the limit. 2. let an already-running
  task finish past the limit.
- **Expected result:** new work blocked at the limit; in-flight task allowed
  to finish, capped at +10% over the limit, never more.
- **Spec file:** `tests/unit/wallet-service.spec.ts` (planned, same file).

### TC-UNIT-029 — Price table refresh cadence + offline fallback (maps to: Phase 6, §8, EC-15)
- **Preconditions:** mock Gateway `/prices` returns a changed price.
- **Steps:** 1. app-open fetch. 2. simulate 6h elapsed → re-fetch.
  3. simulate fetch failure → fallback to `src/shared/prices.ts` defaults.
- **Expected result:** refresh happens on open and every 6h; a price change
  is recorded with an effective-date for staff-profile display; fetch
  failure falls back to the bundled defaults without crashing.
- **Spec file:** `tests/unit/wallet-service.spec.ts` (planned, same file).

### TC-UNIT-030 — Single-machine-per-task enforcement (maps to: Phase 6, §8, EC-41)
- **Preconditions:** same account "logged in" on two `machine_id`s.
- **Steps:** machine A claims a task; machine B attempts to run the same task.
- **Expected result:** task carries one `machine_id`; machine B is refused/
  no-ops rather than double-running it, shared wallet balance stays
  consistent.
- **Spec file:** `tests/unit/wallet-service.spec.ts` (planned, same file).

### Phase 7 — planned (remaining edge cases, system/notify)

### TC-UNIT-031 — Crash-recovery resumes from checkpoint_json (maps to: Phase 7, EC-33)
- **Preconditions:** a task persisted mid-run with `checkpoint_json` set, app
  "crashes" (process killed) before completion.
- **Steps:** restart, open the DB, run crash-recovery on startup.
- **Expected result:** boss is asked to resume from the checkpoint; task is
  never silently restarted from scratch nor silently dropped.
- **Spec file:** `tests/unit/crash-recovery.spec.ts` (planned).

### TC-UNIT-032 — Notification-click routes to the correct chat (maps to: Phase 7, EC-35)
- **Preconditions:** a tray notification fired for a specific channel.
- **Steps:** simulate the notification's click handler.
- **Expected result:** app focuses/opens exactly that channel, not a generic
  home screen.
- **Spec file:** `tests/unit/notifier.spec.ts` (planned).

---

## 2. Screen/flow E2E tests (Playwright-Electron, `tests/e2e/*`)

One entry per SPEC.md §6 row, plus the "Nguyên tắc giao diện bắt buộc" rules.

### TC-FLOW-001 — App shell launches, title, sandboxed renderer, CSP header (maps to: Phase 1, no §6 screen — structural shell)
- **Preconditions:** packaged or dev `.vite/build` output exists.
- **Steps:** launch via Playwright-Electron; check title, `window.mazentas`
  bridge, absence of `require`/`process`, a working `ping()` round-trip.
- **Expected result:** window opens; title = `vi.json`'s `app.name`; no
  Node leakage into the renderer; IPC round-trip succeeds.
- **Spec file:** `tests/e2e/app-launch.spec.ts` — **Implemented**, 1/1 passing.

### TC-FLOW-002 — Đăng nhập, đăng ký, kích hoạt (E1, 1.1–1.6) (maps to: Phase 2)
- **Preconditions:** mock Gateway auth routes live.
- **Steps:** 1. Sign up a new account. 2. Receive/enter activation code.
  3. Log out, log back in with the same credentials. 4. Attempt login with
  wrong password.
- **Expected result:** flow matches design frames 1.1–1.6 exactly (copy from
  `vi.json`); wrong password shows an error without revealing whether the
  email itself exists.
- **Spec file:** `tests/e2e/auth-login-signup.spec.ts` — **Implemented**
  (Round 3, Gwen's official run), 2/2 passing.

### TC-FLOW-003 — Quên mật khẩu 3 bước (1.7 email → 1.8 mã → 1.9 mật khẩu mới) (maps to: Phase 2, EC-25, EC-26)
- **Preconditions:** mock Gateway forgot-password routes live.
- **Steps:** walk all 3 steps for a registered email; separately, start the
  flow for an unregistered email and confirm identical neutral messaging;
  test "Gửi lại mã" before/after its countdown.
- **Expected result:** per EC-25/26's "Cách xử lý" — countdown shown,
  neutral wording regardless of account existence.
- **Spec file:** `tests/e2e/ec-25-26-forgot-password.spec.ts` — **Implemented**
  (Round 3), 3/3 passing — this flow test doubles as the EC-25/EC-26
  edge-case test; see group 3 (TC-EC-25-26 marked Implemented there too,
  same file, not duplicated).

### TC-FLOW-004 — Mở app lần đầu, trang chủ, tab mới (E2, E3) (maps to: Phase 3)
- **Preconditions:** logged-in session, no prior tabs.
- **Steps:** open app; click "+" to open a new tab.
- **Expected result:** home screen renders per E2/E3; "+" opens a fresh tab
  matching E2's frame.
- **Spec file:** `tests/e2e/home-newtab.spec.ts` — **Implemented** (Round 4),
  2/2 passing: a starter chip prefills the composer without sending, then
  "Gửi" opens the team channel; the "Khám phá Kho nhân viên" starter opens
  the Kho screen directly instead of the composer.

### TC-FLOW-005 — Chat và đính kèm file (E4–E6) (maps to: Phase 3)
- **Preconditions:** a channel exists; a fixture file available to attach.
- **Steps:** send a text message; attach a file from `tests/fixtures/`.
- **Expected result:** message appears in channel; attaching a file opens
  it in an editor tab (per §6's "Đính file mở tab editor").
- **Spec file:** `tests/e2e/chat-attach.spec.ts` — **Implemented** (Round 4),
  3/3 passing. **Note:** the design's file-attach button is present but
  deliberately disabled this phase (Phase 5 owns real `FileService`/editor-tab
  wiring per `docs/IMPLEMENTATION_PLAN.md`'s Phase 2 deferral note extended
  to Phase 3) — so this entry's "attaching a file opens an editor tab" half
  is NOT yet exercised; only the disabled-button state is asserted. Flagging
  so Phase 5 doesn't assume this entry already proves the attach→editor path.

### TC-FLOW-006 — Thanh bên 3 chế độ: Chat · Thư mục · Đội (E5) (maps to: Phase 3)
- **Preconditions:** logged-in session.
- **Steps:** switch between all three sidebar modes.
- **Expected result:** each mode renders its own panel; sidebar stays
  248px per the design-fidelity note in `docs/IMPLEMENTATION_PLAN.md` §5.
- **Spec file:** `tests/e2e/sidebar-modes.spec.ts` — **Implemented** (Round
  4), 1/1 passing: switching sidebar mode changes the rail content but never
  the main pane — matching Peter's own read of the design's internal
  evidence (`docs/IMPLEMENTATION_PLAN.md` Round 4 "Deliberately diverged"
  note). **Note:** only the rail-vs-main-pane split is asserted; "Thư mục"
  mode is still a placeholder rail per that same round's writeup (real folder
  tree is Phase 5), and the exact 248px width itself is not independently
  re-measured by this spec (carried from Phase 1's `Shell.tsx` sizing,
  unchanged this phase).

### TC-FLOW-007 — Kết quả, sửa dòng gắn cờ: Duyệt / Yêu cầu sửa (E7, E8) (maps to: Phase 4/5)
- **Preconditions:** a task has produced a `ReviewCard` with a flagged line.
- **Steps:** 1. click "Duyệt". 2. (separately) click "Yêu cầu sửa".
- **Expected result:** Duyệt writes the file and creates a `file_version`;
  Yêu cầu sửa routes to DM per TC-FLOW-012 (E13) with a prefilled note.
- **Spec file:** `tests/e2e/review-card.spec.ts` — **Implemented** (Round 5,
  Gwen's official run), 3/3 passing: installing Hằng from Kho and asking her
  (DM) for an Excel bảng kê lands a live `review_card` with exactly one row
  tagged "Chờ duyệt" and both "Duyệt"/"Yêu cầu sửa" buttons visible (design
  E7's "Hai nút duy nhất trên kết quả"); clicking "Duyệt" flips the row's tag
  to "Đã duyệt" live and both buttons disappear; from the team channel,
  `@Hằng`-assigning the same request and clicking "Yêu cầu sửa" navigates to
  Hằng's own DM with the composer pre-filled with a revision-request line.
  **Note, a real scope split, not a gap:** per
  `docs/IMPLEMENTATION_PLAN.md`'s Phase 4 write-up and `task-service.ts`'s
  own doc comment, "Duyệt writes the file" is only true at the bookkeeping
  level this round — `TaskService.approve()` flips `change_set.status`,
  writes a `file_version` row, and flips `task.status` to `approved`, but
  never touches `node:fs`; making the file's actual bytes on disk match is
  explicitly Phase 5's `FileService` job (SPEC.md §12 row 5's own "Duyệt,
  Yêu cầu sửa, Hoàn tác chạy đúng" — this entry's "maps to: Phase 4/5" tag
  already reflects the split). Phase 5 should not assume real file bytes are
  written yet.

### TC-FLOW-008 — Thư mục: đổi tên, tạo thư mục con tại chỗ (E10, 10.6–10.9) (maps to: Phase 5, EC-19) — **Partially Implemented**
- **Preconditions:** a folder tree exists.
- **Steps:** 1. rename a folder, press Enter. 2. rename to a name that
  already exists at that level. 3. create a subfolder in place, press Esc to
  cancel a separate rename.
- **Expected result:** Enter commits, Esc cancels; duplicate name shows an
  inline error immediately in the rename box (EC-19), not a toast elsewhere.
- **Spec file:** **Corrected 2026-12-11** — the catalog's original
  `tests/e2e/folder-tree.spec.ts` was never built; real coverage lives in
  `tests/e2e/folder-tree-editor.spec.ts` (4 tests) and
  `tests/e2e/folder-tree-newfile-dialog.spec.ts` (4 tests), confirmed by
  reading both directly. What's actually covered: right-click → "Đổi tên"
  on a **file** row (not a folder row) persists a real `fs.renameSync` and
  survives leaving/re-entering "Thư mục" mode; EC-19's duplicate-name error
  on **file creation** (via the "File mới trong {folder}" modal, not the
  original inline-rename-box model the catalog's own steps describe —
  `FolderTree.tsx`'s real interaction model settled on a modal dialog, see
  `editor-inert`/`folder-tree-editor.spec.ts`'s own EC-19 test, line ~177)
  renders inline with the exact `vi.json` copy. **What's genuinely NOT
  covered by any test** (confirmed via `Grep`: no test name/selector
  references a folder-row rename or a "Thư mục con" action anywhere):
  renaming a **folder** itself (only file rename is tested), creating a
  **subfolder** in place (`FolderTree.tsx`'s own context menu has a "Thư
  mục con" item per Round 1's write-up, but no test drives it), and the
  Esc-cancels-a-rename half of the expected result (only Enter-commits is
  proven, for a file). This row stays "Partially Implemented," not
  "Implemented," until those three gaps are closed.

### TC-FLOW-009 — Trạng thái/hộp thoại hệ thống, ví (E11: 11.4, 11.5, 11.10) (maps to: Phase 6/7)
- **Preconditions:** wallet balance near/at low threshold.
- **Steps:** trigger a low-balance system dialog; click "Nạp tiền ↗".
- **Expected result:** dialog matches 11.4/11.5/11.10 frames; "Nạp tiền ↗"
  opens the external browser via `shell.openExternal` (never an in-app
  payment screen, per SPEC.md §1 "Không làm trong v1").
- **Spec file:** `tests/e2e/system-dialog-wallet.spec.ts` (planned).

### TC-FLOW-010 — Cài đặt (E12: 12.1–12.3) (maps to: Phase 2, EC-23, EC-27, EC-29, EC-37)
- **Preconditions:** logged-in session.
- **Steps:** visit each tab: tài khoản (incl. đổi mật khẩu), ngôn ngữ, thư
  mục mặc định, quyền riêng tư, đăng xuất.
- **Expected result:** every field's copy comes from `vi.json`; đổi mật khẩu
  demands the old password (EC-23); turning off chat history and changing
  language mid-task behave per EC-27/EC-29 (noted inline in Settings, not a
  separate dialog).
- **Spec file:** `tests/e2e/settings.spec.ts` — **Implemented** (Round 3),
  2/2 passing (card rendering with `vi.json` copy, privacy-toggle
  persistence). **Note, same shape as TC-UNIT-011's gap:** đổi mật khẩu
  itself is covered separately by `ec-23-change-password.spec.ts`, not this
  file; the EC-27/EC-29 "mid-task" half (language/history change while a
  task is running) is not exercised yet — no `TaskQueue` exists until Phase
  4, so there is no in-flight task to assert against. Not a defect this
  round; flagging so Phase 4/7 doesn't assume EC-27/EC-29 are fully closed.

### TC-FLOW-011 — Yêu cầu sửa → chat riêng, prefilled (E13) (maps to: Phase 5, EC-13 cross-ref)
- **Preconditions:** a ReviewCard with "Yêu cầu sửa" available.
- **Steps:** click it; inspect the resulting DM composer.
- **Expected result:** opens `/chat/dm/:staffId?prefill=`, composer has the
  prefilled note, boss is still the message's sender (not auto-sent on his
  behalf).
- **Spec file:** `tests/e2e/review-card.spec.ts` (the plain-text-prefill path,
  same file as TC-FLOW-007) + `tests/e2e/review-card-dm-context.spec.ts`
  (added Round 9 of the gated Peter→Gwen→Kathy cycle: the ctx
  chip/hint/banner the design's frame f13-1 also shows, cross-checked
  against the file the review row itself names) +
  `tests/e2e/review-card-revision-sentence.spec.ts` (added Round 10: the
  design's literal `"{name} ơi, sửa lại {file}: "` sentence, the ctx chip's
  file-icon badge, and the banner's position as the thread's first item) +
  `tests/e2e/review-card-revision-backlink.spec.ts` (added Round 11: the
  banner's `· E7 Kết quả tổng hợp` back-link, both the cross-channel case —
  requested from "Cả đội," landing in the assignee's DM — and the
  same-channel case — requested from inside the assignee's own DM
  directly).

### TC-FLOW-012 — Đội nhân viên: hồ sơ, Kho install (Đội S1–S5, Kho K1–K3) (maps to: Phase 3)
- **Preconditions:** Kho has ≥2 packages, team has ≥1 existing staff.
- **Steps:** 1. open `/team`, open a staff profile panel. 2. open `/kho`,
  install a new package. 3. open the profile panel in that staff's DM.
- **Expected result:** profile shows trường/lương/thầy chuyên môn/quyền/sổ
  tay per §6's note; Kho install is one-click; already-installed packages
  show the "Đã trong đội · Mở chat" chip (EC-17).
- **Spec file:** `tests/e2e/team-kho.spec.ts` (planned). **Round 12 note:**
  the K1 category-chip icon-badge fidelity fix and the sidebar idle-DM
  subtitle fix (Kathy's Round 11 rescore, items 5/14) are additionally
  covered by a new sibling file, `tests/e2e/sidebar-idle-subtitle-and-kho-badges.spec.ts`
  (3 tests) — not an edit to `team-kho.spec.ts`, per the hard rule.

### TC-FLOW-013 — Bảng dịch khái niệm tooltip (Đội S6) (maps to: Phase 3)
- **Preconditions:** a staff profile with a workplace-jargon field.
- **Steps:** hover/click the "Thật ra là gì" tooltip trigger.
- **Expected result:** every office-jargon concept shown has a technical
  explanation tooltip; none are left unexplained.
- **Spec file:** `tests/e2e/team-glossary-tooltip.spec.ts` — **Implemented**
  (Round 4, Gwen), 4/4 passing: every jargon row in the installed staff's
  profile panel has a "Thật ra là gì?" trigger (5 for an installed Kho
  package with a teacher + monthly limit set); the popover is absent by
  default and only appears after a click, never inline (design S6's own
  rule); the "Trường" popover's text matches `vi.json`'s glossary table
  exactly; clicking the trigger again closes it (toggle, not stacking).
  **Note, a real catalog-vs-implementation gap found this round:** this
  entry originally named `tests/e2e/team-kho.spec.ts` as "same file," but
  that file (written by Peter, Round 4) only covers the K1→K2→K3 install
  flow and never actually exercises `GlossaryTooltip`/`StaffProfilePanel` —
  so TC-FLOW-013 was never really implemented despite reading that way.
  Filled with a new sibling file instead of editing `team-kho.spec.ts`, per
  the hard "new test files only" rule. `tests/e2e/ec-17-already-in-team.spec.ts`
  and `team-kho.spec.ts`'s own EC-17 test still separately cover the
  "Đã trong đội · Mở chat" chip — not duplicated here.

### TC-FLOW-014 — Trình soạn: Word/Excel/PowerPoint-từ-PDF/PDF trích dẫn/Lưu & lịch sử (maps to: Phase 5) — **Partially Implemented, fully reconciled 2026-12-11**
- **Preconditions:** `tests/fixtures/` sample files for each type (in
  practice, every real test below hand-builds its own minimal-but-valid
  fixture via `jszip`/`docx-engine`/`pptx-engine`'s own real builders,
  rather than reading from a shared `tests/fixtures/` directory — no such
  shared directory of office-format samples was ever built).
- **Steps:** open each file type in its editor; make an AI-proposed edit;
  accept via track-changes UI; check version history.
- **Expected result:** ribbon fully Vietnamese; track-changes UI shows
  AI edits distinctly from boss edits; "Lưu & lịch sử" records a
  `file_version`.
- **Spec file:** **No single `tests/e2e/editors.spec.ts` file was ever
  built, and per this reconciliation, never should be** — the real coverage
  that emerged across Phase 5 (restarted)'s 6 rounds is genuinely split by
  format and by concern, not by one "open each type" script. Full
  per-format breakdown, each confirmed by reading the file directly:
  - **Word (.docx):** read + AI-proposed insert/delete accept/reject real
    (`tests/unit/file-service-genoffice-engines.spec.ts`); boss's own
    direct typing + Bold/Italic/Underline + table-preserving safety guard
    real at the unit level (`tests/unit/file-service-direct-edit.spec.ts`,
    5 tests); the real Bold ribbon button + Ctrl+S + close/relaunch/
    re-read-raw-XML round trip real at the e2e level, **Bold only**
    (`tests/e2e/editor-direct-edit-save.spec.ts`, 1 test — see TC-FLOW-020
    for the Italic/Underline/font/align e2e gap). AI-proposed-edit review
    UI (PendingChangeCard, Duyệt/Duyệt tất cả/Từ chối) real at the e2e
    level via direct-sqlite-seeding, not the live chat pipeline
    (`tests/e2e/editor-pending-change-card.spec.ts`, 3 tests).
  - **Excel (.xlsx):** read + AI-proposed `setCell` accept/reject real
    (`file-service-genoffice-engines.spec.ts`, same file as Word's half);
    opening a real `.xlsx` through the real UI real
    (`tests/e2e/folder-tree-editor.spec.ts` test 2). **No boss direct
    cell-editing UI exists at all** — see TC-FLOW-022, a named scope gap,
    not a test gap.
  - **PowerPoint (.pptx):** read (`slides`/`slideTexts`) real; a new
    `setSlideText` AI-proposed-edit accept/reject path real as of Round 6
    (`tests/unit/file-service-pptx-write.spec.ts`, 4 tests) — but, per
    Peter's own Round 6 disclosure confirmed by Gwen, **unreachable by any
    live chat/agent call site today** (same as Word/Excel's write paths —
    nothing in `src/main/agents/*` calls `proposeChange()` for any format
    yet) and with **no permanent e2e coverage** (Gwen's Round 6 live-UI
    verification of the real byte-level write was done via a disposable,
    deleted-after-use e2e spec, per her own report — not a standing
    catalog entry). **No boss direct element-editing UI exists at all** —
    see TC-FLOW-023, a named scope gap.
  - **PDF:** read-only by design (pdf2docx→docx pipeline, reusing the
    `.docx` paragraph renderer) — real as of Round 6, unit-covered
    (`tests/unit/file-service-pdf-read.spec.ts`, 2 tests); no permanent e2e
    coverage either (same disposable-spec situation as `.pptx`'s write
    path above). See TC-FLOW-024 for the "read-only is deliberate, not a
    gap" framing.
  - **"Lưu & lịch sử" / version history:** the save half is covered
    (`editor-direct-edit-save.spec.ts`'s Ctrl+S round trip, and every
    accept-path test above that asserts a real `file_version` row per
    TC-UNIT-024). The **version-history/restore/undo half — `listVersions`/
    `restoreVersion`/`undoTask` — is real, UI-wired code with zero test
    coverage anywhere**, see TC-UNIT-025/026's own notes above; this row
    inherits that same gap rather than duplicating the detail.
  - **Folder tree (Thư mục mode), the entry point to all of the above:**
    real, e2e-covered for files (`folder-tree-editor.spec.ts`,
    `folder-tree-newfile-dialog.spec.ts`) with the folder-rename/
    create-subfolder/Esc-cancel gaps named under TC-FLOW-008.
  TC-FLOW-020–024 (added in the prior, 2026-12-11 catalog-maintenance pass)
  remain the right place for the Word-ribbon-specific ribbon-control detail
  this row doesn't repeat.

### TC-FLOW-020 — Word ribbon's 6 real, wired controls: Bold/Italic/Underline/font-family/font-size/alignment (maps to: Phase 5, Editors)
- **Preconditions:** a `.docx` file open with no pending AI change-set
  (`isEditableSurface === true`), so `formatControlsDisabled === false`.
- **Steps:** for each control — 1. Bold (`.mz-ed-toolbar-bold`, calls
  `toggleFormat('bold')`). 2. Italic (`.mz-ed-toolbar-italic`,
  `toggleFormat('italic')`). 3. Underline (`.mz-ed-toolbar-underline`,
  `toggleFormat('underline')`). 4. the font-family `<select>`
  (`applyFontFamily()`, defaults to "Times New Roman"). 5. the font-size
  `<select>` (`applyFontSizePt()`, defaults to 13pt). 6. the 3 alignment
  buttons (left/center/right, each calling `toggleAlign()`) — select text,
  trigger the control, save (Ctrl+S or "Lưu & lịch sử"), and re-open the
  file fresh to confirm the formatting round-trips through real
  `FormattedRun[][]`/`saveDocx` bytes, not a CSS-only illusion.
- **Expected result:** every one of the 6 controls genuinely mutates the
  `contentEditable` surface's real formatting and survives a save/reopen
  cycle with the correct OOXML (`<w:b/>`/`<w:i/>`/`<w:u/>`/`<w:rFonts>`/
  `<w:sz>`/`<w:jc>`) on disk.
- **Spec file:** `tests/e2e/editor-direct-edit-save.spec.ts` — **Implemented
  for Bold only** (typing + real Bold ribbon click + Ctrl+S + relaunch +
  raw-XML `<w:b/>` check). **Italic/Underline/font-family/font-size/the 3
  alignment buttons are NOT yet exercised by any test** — confirmed via
  `grep` across `tests/e2e/`, zero hits for `.mz-ed-toolbar-italic`,
  `.mz-ed-toolbar-underline`, `mz-ed-toolbar-select`, or `AlignIcon`/align
  button classes. **Planned** for the remaining 5 controls — a natural split
  is one new sibling file (e.g. `editor-direct-edit-formatting-2.spec.ts`)
  covering italic/underline/font/align together, mirroring
  `editor-direct-edit-save.spec.ts`'s own relaunch-and-reread-bytes rigor,
  rather than editing that existing file.

### TC-FLOW-021 — Word ribbon's inert/deferred controls stay correctly disabled (maps to: Phase 5, Editors)
- **Preconditions:** any editor screen open on `tabHome` (the only non-inert
  ribbon tab).
- **Steps:** inspect each of the following for `disabled` + the
  `editor.formatDeferredNote`/`editor.tabDeferredNote` title tooltip (copy:
  "Chức năng này đang được hoàn thiện"): 1–2. the "Đội"/"Dán" group buttons.
  3. the bullet-list button (`editor.formatBulletList`) — **found this pass,
  not named by the coordinator's original 6**: unlike Bold/Italic/
  alignment/etc. (gated by `formatControlsDisabled`, conditionally enabled),
  this one is hardcoded `disabled` unconditionally in
  `EditorScreen.tsx` (~line 883), so it is in fact a 7th always-inert
  control, not one of the 6. 4–5. the 2 "AaBb" paragraph-style preset
  buttons. 6–7. the "Theo dõi sửa" (track changes) / "Ghi chú" (comments)
  group buttons. Also check the 5 non-`tabHome` ribbon tabs
  (`tabInsert`/`tabLayout`/`tabReferences`/`tabReview`/`tabView`), each
  `disabled` with `editor.tabDeferredNote`.
- **Expected result:** all 7 toolbar controls + 5 ribbon tabs are `disabled`
  with the correct deferred-note tooltip, never clickable, regardless of
  `isEditableSurface`/pending-change-set state.
- **Spec file:** `tests/e2e/editor-inert-controls.spec.ts` (planned — net-new
  file; none of the pre-existing editor e2e specs assert on any of these 7+5
  elements' `disabled` state, confirmed via `grep`). **Rationale for
  cataloguing explicitly (per the coordinator's own instruction):** so a
  future round that wires one of these up doesn't silently also leave the
  other dozen-plus still-inert elements untested.

### TC-FLOW-022 — Excel direct cell editing (maps to: Phase 5/6+, Editors) — NOT YET BUILDABLE, feature doesn't exist
- **Status:** confirmed via `grep` across `src/renderer/screens/editors/` —
  `renderContent()`'s `kind === 'grid'` branch renders a plain static
  `<table>` (`content.rows.map(...) → <td>{cell}</td>`); zero
  `contentEditable`, `<input>`, `onChange`, or any other edit-surface
  anywhere for Excel. This is a real, confirmed scope gap, not a latent bug —
  there is currently nothing to test because there is no feature. Named here
  as a placeholder slot so Phase 5's eventual direct-cell-editing work (if/
  when scoped — not committed to any phase's "Xong khi" today) has somewhere
  to land in this catalog rather than being silently added later with no
  cross-reference to this investigation.
- **Spec file:** none yet; reserve `tests/e2e/editor-excel-direct-edit.spec.ts`
  once the feature exists.

### TC-FLOW-023 — PowerPoint direct element editing (maps to: Phase 5/6+, Editors) — NOT YET BUILDABLE, feature doesn't exist
- **Status:** same confirmation method as TC-FLOW-022 — `kind === 'slides'`
  renders a static `.mz-ed-slide-text` div per slide with no edit surface at
  all. Real, confirmed scope gap, not a bug. Named as a placeholder slot,
  same reasoning as TC-FLOW-022.
- **Spec file:** none yet; reserve `tests/e2e/editor-ppt-direct-edit.spec.ts`
  once the feature exists.

### TC-FLOW-024 — PDF read-only by design (maps to: Phase 5, Editors) — scope decision, not a gap
- **Status:** confirmed via `EditorScreen.tsx`'s own `isEditableSurface`
  definition (`pendingChangeSets.length === 0 && content.kind === 'paragraphs'`)
  — a `'pdf'`-kind file's content never satisfies `kind === 'paragraphs'`
  (it's its own distinct `FileContent` kind, deliberately not merged into
  `'paragraphs'` per `docs/IMPLEMENTATION_PLAN.md`'s Phase 5 Round 6 note,
  specifically so a `.pdf` can never pick up the direct-edit/save surface).
  No AI change-set can target a `pdf`-kind file either (confirmed: `pending`
  is always empty for the pdf branch in `renderContent()`). This is a
  deliberate v1 scope decision (PDF is a real-document read surface via
  `pdf2docx`, not an editable one), not a missing-coverage gap — named here
  explicitly so a later round doesn't mistakenly flag it as one.
- **Spec file:** `tests/unit/file-service-pdf-read.spec.ts` (read-path
  already **Implemented**, 2/2 per `docs/IMPLEMENTATION_PLAN.md`'s Phase 5
  Round 6); no edit-path spec file is needed or planned, by design.

### TC-FLOW-015 — Nghiệp vụ mẫu: Thuế, BHXH, Công văn (maps to: Phase 8 smoke test, §11, §12 Phase 8)
- **Preconditions:** full Phase 1–7 stack working against the mock Gateway.
- **Steps:** run each of the three sample scenarios end to end (chat → task →
  review → approve → file written).
- **Expected result:** each scenario completes without a manual workaround;
  this is SPEC.md §12 Phase 8's literal "chạy được kịch bản Thuế" smoke test,
  extended to all three samples.
- **Spec file:** `tests/e2e/nghiep-vu-thue.spec.ts`,
  `tests/e2e/nghiep-vu-bhxh.spec.ts`, `tests/e2e/nghiep-vu-cong-van.spec.ts`
  (planned).

### TC-FLOW-016 — "Nguyên tắc giao diện bắt buộc" — suggestion chips never auto-send (maps to: §6 mandatory UI rules)
- **Preconditions:** a chat screen with suggestion chips visible.
- **Steps:** type partial text in the composer, click a suggestion chip.
- **Expected result:** chip text is appended after what's already typed; the
  message is NOT sent automatically (same assertion needed again for EC-30 —
  see group 3 cross-reference, not duplicated as a separate flow test).
- **Spec file:** `tests/e2e/chat-attach.spec.ts` — **Implemented** (Round 4),
  part of the file's 3/3 passing: an "@" mention suggestion chip only
  appends to the composer and never auto-sends.

### TC-FLOW-017 — "Nguyên tắc giao diện bắt buộc" — AI avatar always labeled, no simulated emotion (maps to: §6 mandatory UI rules)
- **Preconditions:** any chat screen with an AI message.
- **Steps:** inspect every AI-authored message's avatar/label.
- **Expected result:** every AI avatar carries an explicit "AI" label; no
  emoji/emotion simulation anywhere in AI-authored UI copy.
- **Spec file:** `tests/e2e/chat-attach.spec.ts` — **Implemented** (Round 4),
  part of the file's 3/3 passing: AI replies are always labeled "AI"; the
  boss's own message is never labeled that way.

### TC-FLOW-018 — "Nguyên tắc giao diện bắt buộc" — no system-prompt box, no drag-drop diagram builder (maps to: §6 mandatory UI rules)
- **Preconditions:** full app surface available.
- **Steps:** grep the rendered screen tree for any raw system-prompt textarea
  or drag-and-drop flow-diagram builder.
- **Expected result:** neither exists anywhere in the app (SPEC.md is
  explicit these are out of scope for all of v1, not just one screen).
- **Spec file:** `tests/e2e/ui-constraints.spec.ts` (planned).

### TC-FLOW-019 — "Nguyên tắc giao diện bắt buộc" — notebook writes always show an Undo toast (maps to: §6 mandatory UI rules)
- **Preconditions:** a staff's `remember` tool call accepted.
- **Steps:** trigger a notebook write.
- **Expected result:** a toast appears with an explicit Undo action every
  single time, no exceptions.
- **Spec file:** `tests/e2e/notebook.spec.ts` (planned).

---

## 3. Edge-case E2E tests (all 46, `tests/e2e/ec-XX-*.spec.ts`)

Per SPEC.md §9: "Mỗi dòng cần ít nhất một test đầu-cuối đặt tên theo mã."
**Grouped-code decision:** SPEC.md's own §9 table already groups EC-09/EC-11,
EC-25/EC-26, EC-27/EC-29, EC-38/EC-39 into single rows with one shared "Cách
xử lý" — this catalog keeps them as **one combined test each** (not split),
since the spec itself treats them as one scenario with two triggers, and
splitting would just duplicate the same assertion twice under two names.

| ID | EC code(s) | Title | Phase gate | Spec file |
|---|---|---|---|---|
| TC-EC-01 | EC-01 | Mất mạng khi nhân viên đang làm | 7 | `tests/e2e/ec-01-network-loss.spec.ts` |
| TC-EC-02 | EC-02 | Đăng xuất khi việc đang chạy | 7 | `tests/e2e/ec-02-logout-while-running.spec.ts` |
| TC-EC-03 | EC-03 | Xoá, đổi tên file đang có người sửa | 7 | `tests/e2e/ec-03-file-busy-delete-rename.spec.ts` |
| TC-EC-04 | EC-04 | File bị sửa bên ngoài app | 5 | `tests/e2e/ec-04-external-edit.spec.ts` |
| TC-EC-05 | EC-05 | Ví không đủ / về 0 giữa việc | 6 | `tests/e2e/ec-05-wallet-zero.spec.ts` |
| TC-EC-06 | EC-06 | Gửi file có CCCD, MST | 7 | `tests/e2e/ec-06-pii-detect.spec.ts` |
| TC-EC-07 | EC-07 | Kết quả sai nhưng trông chắc chắn | 7 | `tests/e2e/ec-07-unreconciled-flag.spec.ts` |
| TC-EC-08 | EC-08 | Gói bị gỡ khỏi Kho | 7 | `tests/e2e/ec-08-package-removed.spec.ts` |
| TC-EC-09-11 | EC-09, EC-11 | `@` người ngoài đội / không ai phù hợp | 3 | `tests/e2e/ec-09-11-mention-fallback.spec.ts` |
| TC-EC-10 | EC-10 | Hai nhân viên cùng một file | 4 | `tests/e2e/ec-10-filelock-queue.spec.ts` |
| TC-EC-12 | EC-12 | Hãng của nhân viên lỗi | 7 | `tests/e2e/ec-12-provider-down.spec.ts` |
| TC-EC-13 | EC-13 | Yêu cầu sửa lặp mãi | 5 | `tests/e2e/ec-13-revision-loop.spec.ts` |
| TC-EC-14 | EC-14 | Chạm hạn mức tháng | 6 | `tests/e2e/ec-14-monthly-limit.spec.ts` |
| TC-EC-15 | EC-15 | Hãng đổi giá | 6 | `tests/e2e/ec-15-price-change.spec.ts` |
| TC-EC-16 | EC-16 | Gói có bản mới | 7 | `tests/e2e/ec-16-package-update.spec.ts` |
| TC-EC-17 | EC-17 | Cài người đã có trong đội | 3 | `tests/e2e/ec-17-already-in-team.spec.ts` |
| TC-EC-18 | EC-18 | Nạp tiền chưa về ví | 6 | `tests/e2e/ec-18-deposit-pending.spec.ts` |
| TC-EC-19 | EC-19 | Đổi tên trùng | 5 | `tests/e2e/folder-tree-editor.spec.ts` (corrected 2026-12-11 — see note below the table) |
| TC-EC-20 | EC-20 | Thư mục làm việc bị mất | 7 | `tests/e2e/ec-20-folder-missing.spec.ts` |
| TC-EC-21 | EC-21 | File quá lớn, hỏng, có mật khẩu | 7 | `tests/e2e/ec-21-bad-file.spec.ts` |
| TC-EC-22 | EC-22 | Cùng file mở hai tab | 7 | `tests/e2e/ec-22-duplicate-tab.spec.ts` |
| TC-EC-23 | EC-23 | Đổi mật khẩu khi đã đăng nhập | 2 | `tests/e2e/ec-23-change-password.spec.ts` |
| TC-EC-24 | EC-24 | Đóng cửa sổ khi việc đang chạy | 7 | `tests/e2e/ec-24-close-while-running.spec.ts` |
| TC-EC-25-26 | EC-25, EC-26 | Gửi lại mã / email chưa đăng ký | 2 | `tests/e2e/ec-25-26-forgot-password.spec.ts` |
| TC-EC-27-29 | EC-27, EC-29 | Tắt lịch sử chat / đổi ngôn ngữ khi việc đang chạy | 7 | `tests/e2e/ec-27-29-settings-live.spec.ts` |
| TC-EC-28 | EC-28 | Duyệt dở rồi đóng tab | 7 | `tests/e2e/ec-28-partial-approve-close.spec.ts` |
| TC-EC-30 | EC-30 | Bấm gợi ý khi ô chat đã có chữ | 7 | `tests/e2e/ec-30-suggestion-append.spec.ts` |
| TC-EC-31 | EC-31 | Nhiều việc cùng chạy khi ví về 0 | 6 | `tests/e2e/ec-31-multi-task-wallet-zero.spec.ts` |
| TC-EC-32 | EC-32 | Đổi hãng, dữ liệu tới hãng mới | 7 | `tests/e2e/ec-32-provider-switch-pii.spec.ts` |
| TC-EC-33 | EC-33 | App tắt đột ngột, máy ngủ | 7 | `tests/e2e/ec-33-crash-recovery.spec.ts` |
| TC-EC-34 | EC-34 | Hàng chờ file bị kẹt | 7 | `tests/e2e/ec-34-filelock-stuck.spec.ts` |
| TC-EC-35 | EC-35 | Thông báo khi app ở khay | 7 | `tests/e2e/ec-35-tray-notification.spec.ts` |
| TC-EC-36 | EC-36 | CCCD trong ảnh scan | 7 | `tests/e2e/ec-36-pii-in-scan.spec.ts` |
| TC-EC-37 | EC-37 | Đổi thư mục mặc định khi việc đang chạy | 7 | `tests/e2e/ec-37-default-folder-change.spec.ts` |
| TC-EC-38-39 | EC-38, EC-39 | Xoá file sau khi dừng việc / tên bản trùng | 7 | `tests/e2e/ec-38-39-delete-duplicate-name.spec.ts` |
| TC-EC-40 | EC-40 | Sếp sửa file nhân viên đang giữ | 7 | `tests/e2e/ec-40-boss-edits-locked-file.spec.ts` |
| TC-EC-41 | EC-41 | Một tài khoản trên hai máy | 6 | `tests/e2e/ec-41-two-machines.spec.ts` |
| TC-EC-42 | EC-42 | Phiên đăng nhập hết hạn khi ở khay | 7 | `tests/e2e/ec-42-session-expired-tray.spec.ts` |
| TC-EC-43 | EC-43 | Duyệt rồi mới thấy sai | 7 | `tests/e2e/ec-43-approved-then-wrong.spec.ts` |
| TC-EC-44 | EC-44 | Hoàn tác khi việc khác đã dùng kết quả | 7 | `tests/e2e/ec-44-undo-dependent-task.spec.ts` |
| TC-EC-45 | EC-45 | Lịch sử phiên bản | 7 | `tests/e2e/ec-45-version-history.spec.ts` |
| TC-EC-46 | EC-46 | Hãng của Mazen lỗi | 7 | `tests/e2e/ec-46-deputy-provider-down.spec.ts` |
| TC-EC-47 | EC-47 (new, 2026-12-11) | Duyệt sửa file do AI đề xuất nhưng file không đổi | 5 | `tests/unit/propose-edit-ops-shape-bug.spec.ts` |

**EC-47 is new, found this pass (2026-12-11), not yet in `docs/SPEC.md` §9's
literal 46-row table** — flagged for Huy/the coordinator to add there
officially; this catalog tracks it now rather than letting a confirmed,
code-verified bug go unlisted while waiting on a spec edit. **Also a
deliberate naming-convention deviation, disclosed:** every other EC row
names a `tests/e2e/ec-XX-*.spec.ts` file per this section's own
`ec-XX-slug` convention; EC-47 instead names a `tests/unit/*` file, because
the bug is a pure backend data-integrity defect (real bytes never change on
disk) provable deterministically at the service/tool layer with zero UI
involved — an e2e wrapper would only add Electron/Playwright overhead
without adding assertion coverage. See TC-UNIT-033 above for the full entry
(preconditions/steps/expected-vs-actual); not duplicated here.

**Phase 5's other three EC rows, reconciled 2026-12-11 (cross-check against
real files on disk, not the discarded Round 1/2 minimal-footprint section):**
- **TC-EC-19 is `Implemented`**, corrected above — the catalog's original
  `ec-19-rename-conflict.spec.ts` filename was never built; the real test
  lives inside `tests/e2e/folder-tree-editor.spec.ts` (its own test named
  "EC-19 — creating a file with a name that already exists shows the inline
  duplicate-name error, not a crash," line ~177), confirmed passing per
  every Phase 5 (restarted) round's official Gwen run from Round 1 onward
  (with two in-round corrections along the way for the real selector/copy,
  both disclosed in `docs/TEST_RESULTS.md`'s own Round 1/2/3 sections).
  Note the trigger is file creation specifically ("File mới trong
  {folder}"), not a folder-rename collision — see TC-FLOW-008's own note
  for the still-open folder-rename gap.
- **TC-EC-04 stays `Planned`** — no dedicated test file exists
  (`tests/e2e/ec-04-external-edit.spec.ts` was never built), but per
  TC-UNIT-023's own note above, the underlying feature (hash/mtime
  detection + the `.mz-ed-banner` UI warning) is real and UI-wired, just
  untested. Not the same as a feature that doesn't exist yet.
- **TC-EC-13 stays `Planned`, genuinely unbuilt** (not just untested) —
  confirmed via `Grep` for any revision-loop-detection logic anywhere in
  `src/main/agents/*`: none exists. `docs/TEST_RESULTS.md`'s own Phase 1-4
  gated-cycle Round 10 entry (Peter) already flagged this precisely: a
  `revision_round` DB column exists but is confirmed unwired, and this test
  case is itself explicitly Phase-5-gated per this catalog's own gate list
  below — nothing found in the Phase 5 (restarted) Round 1-6 history
  changes that assessment.

All 46 codes (EC-01 through EC-46) are accounted for above, each appearing in
exactly one row, **plus the new EC-47 found this pass**. Status, as of Round 3 (2026-12-08): **TC-EC-23 and
TC-EC-25-26 are `Implemented` and passing** (`tests/e2e/ec-23-change-password.spec.ts`
2/2, `tests/e2e/ec-25-26-forgot-password.spec.ts` 3/3 — Gwen's official run)
— Phase 2's two hard-gated EC codes per §12.

**As of Round 4 (2026-12-08): TC-EC-09-11 and TC-EC-17 are also `Implemented`
and passing** — Phase 3's two hard-gated EC codes per §12's Phase 3 gate
(`docs/IMPLEMENTATION_PLAN.md`'s own cross-reference, not a literal §12
"Xong khi" phrase the way EC-23/25/26 is for Phase 2). `tests/e2e/ec-09-11-mention-fallback.spec.ts`
1/1 (`@`-mentioning someone outside the team surfaces a Kho-suggestion card;
"Cài" installs + opens their DM), `tests/e2e/ec-17-already-in-team.spec.ts`
1/1 (once installed via that same suggestion-card path, the package is never
suggested again) — both confirmed by Gwen's official run, plus EC-17 is
cross-checked a second way, unprompted by this catalog, by `tests/e2e/team-kho.spec.ts`'s
own "EC-17" test (the plain K1-browse install path, not the `@mention`
fallback path) and `tests/unit/kho-service.spec.ts`'s TC-UNIT-014 at the
service layer — three independent angles on the same rule, not duplication,
since each exercises a different entry point into the same "already
installed" short-circuit.

**As of Round 5 (2026-12-08, the loop's last round): TC-EC-10 is also
`Implemented` and passing** — Phase 4's one hard-gated EC code per the
phase-gate mapping below. `tests/e2e/ec-10-filelock-queue.spec.ts` 1/1
(Gwen's official run): a team message that `@mentions` two installed staff
and names a file an earlier message already created drives both staff's
tasks through `TaskQueue`/`FileLock` for real serialization (not mocked) —
the resulting `review_card` shows both rows referencing the identical
filename, both land as "Chờ duyệt", and both are independently approvable to
"Đã duyệt" with no corruption, deadlock, or one row stuck behind the other.
Every EC row other than TC-EC-23/25-26/09-11/17/10 remains `Planned`; no
phase before 4 owned any further EC code (confirmed by §12's phase-gate
table). **As of the 2026-12-11 catalog-maintenance pass: TC-EC-47 is also
`Implemented` — but deliberately currently FAILING (red)**, documenting a
real, confirmed, unfixed bug rather than a gap in coverage; see TC-UNIT-033
above for the full detail (this row's spec file is the same one). It is not
counted toward any phase's "all green" gate until Peter fixes the underlying
`propose_edit`/`acceptChangeSet` bug — Phase 5's gate (below) is updated to
flag this explicitly rather than silently counting a red test as passing.
**Also as of the 2026-12-11 catalog-maintenance pass: TC-EC-19 is `Implemented`
and passing** (`tests/e2e/folder-tree-editor.spec.ts`'s own EC-19 test, real
coverage that already existed across every Phase 5 (restarted) round since
Round 1 but was uncredited here due to the catalog naming a filename that
was never built — see the group-3 table/note above for detail). TC-EC-04/13
remain `Planned`, TC-EC-05/14/15/18/31/41 remain `Planned` (Phase 6 scope,
untouched by Phase 5), every other row not named above remains `Planned`.
Detail entry template for each, once written (example using the
first one as the pattern every other row's spec file should follow):

### TC-EC-01 — Mất mạng khi nhân viên đang làm (maps to: EC-01, Phase 7)
- **Preconditions:** a staff task actively streaming from the mock Gateway.
- **Steps:** 1. simulate the mock Gateway becoming unreachable mid-stream
  (network-loss scenario, group 4). 2. observe app behavior. 3. restore
  connectivity.
- **Expected result:** all active tasks pause, checkpoint preserved; app
  auto-retries on its own once connectivity returns, no data loss, no boss
  prompt needed for the retry itself (per §9 general rule 2).
- **Spec file:** `tests/e2e/ec-01-network-loss.spec.ts` (planned).

*(The remaining 45 rows above follow the same template — preconditions/steps/
expected result taken directly from SPEC.md §9's "Khung"/"Cách xử lý"
columns for that code, cross-referenced against the matching design frame
number. Writing out all 45 in full prose here would just restate the table
above in longer form with no new information yet to add — they get expanded
to this full template as each is actually implemented, same as TC-EC-01, so
each round's catalog update adds detail to exactly the rows Peter is about to
build rather than speculative prose for rows 6+ phases away.)*

---

## 4. Mock-Gateway scenario coverage

Cross-referencing groups 2–3 rather than duplicating; the mock Gateway
(`src/main/gateway/mock-server.ts`) is the shared mechanism behind many rows
above, not a separate feature to test in isolation beyond its own
shape (TC-UNIT-002 already covers health/501-stub/port-release/client).

| Scenario (§7/§8/§11) | Covered by |
|---|---|
| `provider_down` | TC-EC-12 (staff's own provider), TC-EC-46 (Mazen's provider) |
| `wallet_empty` | TC-EC-05, TC-EC-31, TC-UNIT-021, TC-UNIT-027 |
| `limit_reached` | TC-EC-14, TC-UNIT-028 |
| `session_expired` | TC-EC-42, TC-UNIT-007 (session storage) |
| `rate_limited` | TC-EC-12/EC-46's error-code variants — **gap, flagged:** no
  dedicated row currently isolates `rate_limited` from `provider_down`'s
  general "hãng lỗi" framing; add a dedicated assertion inside
  `ec-12-provider-down.spec.ts` (or a new `ec-12b-rate-limited.spec.ts` if the
  behavior turns out to differ) once Phase 7 is underway — SPEC.md §7 lists
  it as a distinct Gateway error code but §9's EC table doesn't name a
  distinct user-facing scenario for it, which itself may be worth flagging to
  Huy rather than guessing a UI treatment. |
| Network loss | TC-EC-01 |
| Wallet-to-zero mid-task | TC-EC-05, TC-EC-31 |
| Mid-session price change | TC-EC-15, TC-UNIT-029 |
| `propose_edit` tool-call shape (mock LLM's real `/llm/stream` scripted response for an existing-file edit) | TC-EC-47 / TC-UNIT-033 — found 2026-12-11 to not round-trip correctly into `acceptChangeSet()`, see that entry. Not one of the 5 named Gateway error codes, but flagged here since it's the same `mock-llm-routes.ts` file this table otherwise cross-references. |

---

## 5. Security tests

Per SPEC.md §10. Several already have unit coverage from Phase 1; the rest
are planned for the phase that first introduces the relevant surface.

### TC-SEC-001 — Sandbox + contextIsolation + no nodeIntegration (maps to: §10, Phase 1)
- Covered by TC-UNIT-005 (window options) and TC-FLOW-001 (runtime proof via
  e2e: no `require`/`process` in the renderer). **Implemented.**

### TC-SEC-002 — Strict CSP, no third-party origins (maps to: §10, Phase 1)
- Covered by TC-UNIT-004. **Implemented.**

### TC-SEC-003 — Navigation/new-window denial outside allow-list (maps to: §10, Phase 1)
- Covered by TC-UNIT-006. **Implemented.**

### TC-SEC-004 — Preload exposes only declared channels; zod validation on every handler (maps to: §10, Phase 2+)
- **Preconditions:** a handler registered via the Phase 2+ `ipc/*.ts` pattern.
- **Steps:** 1. call a handler with a payload that fails its zod schema.
  2. attempt to call a channel name not declared in `ipc-channels.ts` from
  the renderer.
- **Expected result:** malformed payload is rejected with a typed error, never
  reaches service logic; undeclared channel names are not callable at all
  (preload never exposes them).
- **Spec file:** `tests/unit/ipc-contract.spec.ts` (Phase 1's file, covers
  `app.ts` only — **Implemented**) plus `tests/unit/ipc-contract-phase2.spec.ts`
  — **Implemented** (Round 3, Gwen), 7/7 passing, covering
  `registerAuthIpc`/`registerSettingsIpc` (malformed-payload rejection before
  the service is called, senderFrame mismatch rejection, one happy-path per
  handler) — plus `tests/unit/ipc-contract-phase3.spec.ts` — **Implemented**
  (Round 4, Peter; confirmed by Gwen's official run), 9/9 passing, same
  pattern applied to `registerTeamIpc`/`registerKhoIpc`/`registerChatIpc`
  (`team.getProfile`, `kho.install`, `chat.send` — malformed/empty-payload
  rejection, senderFrame-mismatch rejection, one happy-path each); plus
  `tests/unit/ipc-contract-phase4.spec.ts` — **Implemented** (Round 5,
  Gwen's official run), 8/8 passing, same pattern applied to
  `registerTaskIpc` (`task.get`/`task.approve` — malformed-empty-id
  rejection before the service method is called, senderFrame-mismatch
  rejection, one happy-path each, plus `task.get`'s `ok:true`/`data:null` for
  an unknown id and `task.approve`'s typed-error — not a thrown exception —
  for a task that isn't awaiting review). Each phase that introduces new
  `ipc/*.ts` handlers adds its own sibling file rather than extending
  `ipc-contract.spec.ts` itself, per the hard "never edit an existing spec
  file" rule — not a one-time check.

### TC-SEC-005 — Path traversal / symlink escape blocked (maps to: §10, Phase 5)
- Same as TC-UNIT-022; cross-referenced here since §10 calls it out
  explicitly as a security requirement, not just a FileService correctness
  concern. **Note (2026-12-11 reconciliation):** per TC-UNIT-022's own
  updated note, the real guard function (`resolveSafePath()`) exists and is
  correctly implemented but is dead code — not called from any real read/
  write path today. Worth a security-specific flag beyond the plain
  correctness framing: an unused guard with this name reads as covered when
  it isn't, which is exactly the kind of gap §10 exists to catch.

### TC-SEC-006 — PII detection before send to Gateway (maps to: §10, EC-06, EC-36, Phase 7)
- **Preconditions:** a file/message containing a CCCD-shaped or MST-shaped
  number; separately, a scanned image containing the same.
- **Steps:** attempt to send each to a staff/Gateway call.
- **Expected result:** text-based PII is detected and the boss is asked
  before sending, with an option to redact (EC-06); PII inside a scanned
  image that cannot be redacted blocks sending that page entirely rather than
  sending it anyway (EC-36).
- **Spec file:** `tests/e2e/ec-06-pii-detect.spec.ts`,
  `tests/e2e/ec-36-pii-in-scan.spec.ts` (planned — same files as TC-EC-06/36;
  listed here too since this is also a §10 security requirement, not only an
  edge case).

### TC-SEC-007 — No file/chat content ever reaches the logs (maps to: §10, all phases)
- **Preconditions:** any service that logs (`getLogger`).
- **Steps:** exercise representative call sites (chat send, file write, task
  run) with content containing an obviously-identifiable string (e.g. a
  unique sentinel value), then grep the actual log file output.
- **Expected result:** log files contain only event codes and ids, never the
  sentinel value — i.e. never raw file or chat content, matching §10's "Log
  chỉ ghi mã sự kiện và id" and `docs/IMPLEMENTATION_PLAN.md` §1b's note that
  the logger's masking is defense-in-depth, not the only safeguard; this test
  should assert on *every* logger call site added by a phase, not just one.
- **Spec file:** `tests/unit/logger-no-content.spec.ts` (planned — grows one
  call-site assertion per phase that adds a new logged event).

---

## 6. Non-functional / release tests

Per SPEC.md §11 (the 5 CI gates) and §12's phase-8 criteria.

### TC-NF-001 — `npm run typecheck` gate (maps to: §11, every phase)
- **Expected result:** zero TypeScript errors across all project tsconfigs
  (`tsconfig.main.json`, `tsconfig.renderer.json`, `tsconfig.e2e.json`), with
  the renderer config unable to resolve Node/Electron main-process types.
- **Status (Round 2):** **Green.**

### TC-NF-002 — `npm run lint` gate (maps to: §11, every phase)
- **Expected result:** `eslint . --max-warnings 0` clean on every file under
  `src/`, `tests/`.
- **Status (Round 2):** **Green.**

### TC-NF-003 — `npm test` gate (maps to: §11, every phase)
- **Expected result:** all Vitest specs under `tests/unit/*` pass.
- **Status (Round 2):** **21/21 green.**
- **Status (Round 3):** **43/43 green** (9 spec files: the 6 from Round 2 +
  `auth-service.spec.ts` (Peter), `settings-service.spec.ts` (Peter),
  `ipc-contract-phase2.spec.ts` (new this round, Gwen)).
- **Status (Round 4):** **65/65 green** (64 Peter's Phase 3 work + Gwen's
  1-line correction to `mock-gateway.spec.ts`'s stale `/kho` assertion).
- **Status (Round 5, the loop's last round):** **104/104 green** (65 from
  Rounds 1-4 unchanged + 39 net-new: `cost-calculation.spec.ts` 15,
  `file-lock.spec.ts` 5, `task-queue.spec.ts` 4, `agent-runtime.spec.ts` 8,
  `ipc-contract-phase4.spec.ts` 8 — Gwen's official run, matching Peter's own
  sanity number exactly).

### TC-NF-004 — `npm run e2e` gate (maps to: §11, every phase)
- **Expected result:** all Playwright-Electron specs under `tests/e2e/*`
  pass, against the mock Gateway only — never a real provider.
- **Status (Round 2):** **1/1 green** (only `app-launch.spec.ts` exists so far).
- **Status (Round 3):** **10/10 green** (`app-launch.spec.ts` +
  `auth-login-signup.spec.ts` ×2, `ec-23-change-password.spec.ts` ×2,
  `ec-25-26-forgot-password.spec.ts` ×3, `settings.spec.ts` ×2), run twice
  from a clean `.vite`/`out` rebuild (`rm -rf .vite out && npm run package`)
  with no flakiness observed either time.
- **Status (Round 4):** **25/25 green** (21 Peter's Phase 3 specs + 4 Gwen's
  new `team-glossary-tooltip.spec.ts`), run twice from a clean rebuild, no
  flakiness.
- **Status (Round 5, the loop's last round):** **29/29 green**, run twice
  from a clean rebuild (`rm -rf .vite out && npm run package`, one
  `@electron/get fetch failed` retry, same known environmental flakiness
  every round has hit, succeeded on retry) — no flakiness across either
  Playwright run itself. **Combined `test`+`e2e` this round: 133/133
  (100%), up from Round 4's 90/90 (100%).**

### TC-NF-005 — `npm run make` gate (maps to: §11, every phase)
- **Expected result:** Electron Forge produces a Windows installer (Squirrel/
  MSI) without error, unsigned until Phase 8.
- **Status (Round 2):** not re-run by Gwen this round (Peter confirmed green
  twice; out of Gwen's normal scope per the coordinator's instruction — see
  `docs/IMPLEMENTATION_PLAN.md` loop log row 2). Note: `@electron/get`'s
  `SHASUMS256.txt` fetch is flaky in this environment on both rounds so far;
  succeeds on retry both times observed.

### TC-NF-006 — Migration runs on startup with pre-migration backup (maps to: §11, Phase 1/8)
- Covered by TC-UNIT-001's third assertion. **Implemented.**

### TC-NF-007 — Signed installer (maps to: §11, §12 Phase 8)
- **Expected result:** `npm run make`'s installer is code-signed, not just
  producible.
- **Spec file:** extend `tests/e2e` or a packaging-check script once Phase 8
  adds signing (planned; no code-signing exists yet, correctly — not due
  until Phase 8).

### TC-NF-008 — Deferred update: install only on boss's exit, never mid-task (maps to: §11, §12 Phase 8)
- **Preconditions:** a new release channel build available, a task running.
- **Steps:** simulate an available update while a task is active; then while
  the app is idle/quitting.
- **Expected result:** update does not install while any task is running;
  installs on the next app exit once idle.
- **Spec file:** `tests/e2e/update-deferred.spec.ts` (planned, Phase 8).

### TC-NF-009 — Phase 8 smoke test: clean-machine install + Thuế scenario (maps to: §12 Phase 8 "Xong khi")
- Same as TC-FLOW-015's Thuế scenario, run specifically against a fresh
  installer on a clean Windows machine (not just the dev/test build) — this
  is the literal §12 Phase 8 acceptance bar, kept as its own entry since it
  has a different precondition (clean machine, installed app) than
  TC-FLOW-015's dev-mode run.
- **Spec file:** manual/CI-runner checklist, not a Playwright spec (planned,
  Phase 8 — needs a disposable Windows VM/image, out of scope for a Vitest/
  Playwright spec file).

---

## 7. Phase-gate mapping

For each of SPEC.md §12's 8 phases: which test cases from groups 1–6 must
pass before that phase's "Xong khi" is satisfied.

### Phase 1 — Khung app
**Xong khi:** "App mở được, CI chạy đủ 5 lệnh."
**Gate:** TC-UNIT-001 through TC-UNIT-006, TC-FLOW-001, TC-NF-001 through
TC-NF-006. **Status: all passing as of Round 2 (22/22 combined test+e2e).**

### Phase 2 — Tài khoản
**Xong khi:** "Test EC-23, EC-25, EC-26 qua."
**Gate:** TC-EC-23, TC-EC-25-26 (hard requirement per §12), plus
TC-UNIT-007–011, TC-FLOW-002, TC-FLOW-003, TC-FLOW-010 (the screens those
edge cases live inside — a passing EC test implies the underlying screen
works, but the screen tests catch non-EC regressions the EC tests don't
target, e.g. plain happy-path signup). **Status: all passing as of Round 3
(2026-12-08, Gwen's official run)** — `typecheck`/`lint` green, `npm test`
43/43, `npm run e2e` 10/10. Phase 2's "Xong khi" (EC-23/25/26 passing) is
satisfied. Open items carried forward, not blocking this gate: EC-37's
mid-task half (TC-UNIT-011) and EC-27/EC-29's mid-task half (TC-FLOW-010)
are only partially exercised pending Phase 4's `TaskQueue`; EC-02 (logout
while tasks running) is stubbed in `LogoutConfirmDialog` for the same
reason.

### Phase 3 — Chat và đội
**Xong khi:** "Cài được nhân viên từ Kho giả và chat với họ."
**Gate:** TC-UNIT-012–015, TC-FLOW-004–006, TC-FLOW-012–013, TC-FLOW-016–017
(mandatory-UI-rule chips/avatar tests — first exercisable here since Phase 3
is the first phase with a real chat screen), TC-EC-09-11, TC-EC-17. **Status:
all passing as of Round 4 (2026-12-08, Gwen's official run)** —
`typecheck`/`lint` green, `npm test` 65/65, `npm run e2e` 25/25 (run twice,
no flakiness). Phase 3's "Xong khi" literal criterion (install from Kho,
then chat with the installed staff) is satisfied by `tests/e2e/team-kho.spec.ts`'s
K1→K2→K3 flow. One real gap found and closed this round, not left `Planned`:
TC-FLOW-013 named `team-kho.spec.ts` as its spec file but that file never
actually exercised the glossary tooltip; filled with a new sibling file,
`tests/e2e/team-glossary-tooltip.spec.ts` (4/4 passing) — see that entry's
own note above. Open items carried forward, not blocking this gate: TC-FLOW-005's
"attach a file opens an editor tab" half is deferred to Phase 5
(`FileService` doesn't exist yet); TC-UNIT-012's full `message` row-shape
assertion will be more completely exercised once Phase 4's `AgentRuntime`
replaces `ChatService.send()`'s current documented-stub internals.

### Phase 4 — Agent
**Xong khi:** "Giao một việc Excel, nhận kết quả vào khay duyệt."
**Gate:** TC-UNIT-016–021, TC-FLOW-007 (ReviewCard), TC-EC-10. **Status: all
passing as of Round 5 (2026-12-08, Gwen's official run, the loop's last
round)** — `typecheck`/`lint` green (3 configs / 0 warnings), `npm test`
104/104, `npm run e2e` 29/29 (run twice from a clean rebuild, no flakiness).
Phase 4's literal "Xong khi" is satisfied end-to-end by
`tests/e2e/review-card.spec.ts`'s first test (a DM Excel request lands a
live `needs_review` review card) and the unit-level companion in
`tests/unit/agent-runtime.spec.ts`'s own happy-path test. Open items carried
forward, not blocking this gate (all explicitly flagged by Peter in
`docs/IMPLEMENTATION_PLAN.md`'s Phase 4 §4, re-confirmed by Gwen, not
newly found): real `node:fs` I/O for `create_file`/`propose_edit`/
`TaskService.approve()` is Phase 5's `FileService`; the real wallet top-up
flow ("Nạp tiền ↗") is reserved/disabled, Phase 6's job; `ask_boss`/
`remember` tool calls are recognized by `staff.ts` but never dispatched —
genuinely unimplemented, not just untested, flagged for whichever of Phase
6/7 builds that UI flow; `FileLock.checkStalled()`'s 10-minute stale-lock
detection is unit-proven (TC-UNIT-019) but nothing calls it on a timer and
there is no boss-facing "đề xuất nhả" UI yet — likely Phase 7; no dedicated
e2e proof exists for `crash-recovery.ts`'s `recoverFromCrash()` (would need
killing the process mid-task, which Playwright-Electron doesn't easily do) —
only unit-level DB-state coverage exists.

### Phase 5 — File và trình soạn
**Xong khi:** "Duyệt, Yêu cầu sửa, Hoàn tác chạy đúng."
**Gate:** TC-UNIT-022–026, TC-FLOW-008, TC-FLOW-011, TC-FLOW-014,
TC-SEC-005, TC-EC-04, TC-EC-13, TC-EC-19, plus (added 2026-12-11)
TC-UNIT-033, TC-FLOW-020–024, TC-EC-47.
**Status note, fully reconciled 2026-12-11 (supersedes the prior pass's
"flagged, not fixed this pass" placeholder above):** per-entry status,
each independently verified against the real files on disk and
`docs/TEST_RESULTS.md`'s Phase 5 (restarted) Round 1–6 history, not
assumed:
- **TC-UNIT-022 — `Planned`** (real `resolveSafePath()` guard exists but is
  dead code, zero test coverage; see its own note above).
- **TC-UNIT-023 — `Planned`** (real hash/mtime detection + real UI banner,
  zero test coverage; priority gap).
- **TC-UNIT-024 — `Implemented`** (corrected this pass —
  `file-service-genoffice-engines.spec.ts` + `file-service-pptx-write.spec.ts`
  prove accept-writes-and-versions / reject-doesn't for word/excel/ppt).
- **TC-UNIT-025 — `Planned`** (real 30-day-retention constant + real
  `listVersions`/`restoreVersion` + real "Khôi phục" UI, zero test
  coverage; priority gap).
- **TC-UNIT-026 — `Planned`** (real `undoTask`/`findDependentTasks` + real
  "Hoàn tác" UI with the EC-44 dependent-task banner, zero test coverage;
  priority gap).
- **TC-UNIT-033 — `Implemented`, deliberately RED** (real, confirmed,
  unfixed bug — blocks this gate until Peter fixes
  `propose_edit`/`acceptChangeSet`; unchanged from the prior pass).
- **TC-FLOW-008 — `Partially Implemented`** (corrected this pass — real
  file rename + EC-19 e2e coverage exists under
  `folder-tree-editor.spec.ts`/`folder-tree-newfile-dialog.spec.ts`, but
  folder-rename/create-subfolder/Esc-cancel are untested).
- **TC-FLOW-011 — `Implemented`** (unchanged from before this pass; 4
  spec files, see its own entry in group 2).
- **TC-FLOW-014 — `Partially Implemented`** (fully reconciled this pass —
  see its own entry for the per-format breakdown; no single `editors.spec.ts`
  file exists or should).
- **TC-FLOW-020 — `Partially Implemented`** (Bold only, unchanged).
- **TC-FLOW-021 — `Planned`** (unchanged).
- **TC-FLOW-022/023 — explicit scope gaps**, not gating (no feature exists
  for Excel/PowerPoint direct editing; unchanged).
- **TC-FLOW-024 — `Implemented`** (read-path; unchanged).
- **TC-SEC-005 — same status as TC-UNIT-022** (`Planned`, dead-code guard).
- **TC-EC-04 — `Planned`** (real feature, zero test coverage — see its own
  note above; corrected framing this pass, status unchanged).
- **TC-EC-13 — `Planned`**, genuinely unbuilt (confirmed again this pass;
  unchanged).
- **TC-EC-19 — `Implemented`** (corrected this pass —
  `folder-tree-editor.spec.ts`'s own EC-19 test; the catalog's original
  `ec-19-rename-conflict.spec.ts` filename was never built).
- **TC-EC-47 — `Implemented`, deliberately RED** (same bug as
  TC-UNIT-033, unchanged from the prior pass).

**Net effect on the gate:** this phase's literal "Xong khi" ("Duyệt, Yêu
cầu sửa, Hoàn tác chạy đúng") is **not yet fully met** — "Duyệt" (accept)
is genuinely proven (TC-UNIT-024, modulo the real `propose_edit`-shape bug
TC-UNIT-033/EC-47 found in the live chat path specifically), "Yêu cầu sửa"
is proven (TC-FLOW-011), but "Hoàn tác" (undo) has a real, UI-wired
implementation with **zero test coverage** (TC-UNIT-026) — the literal
Vietnamese acceptance criterion names a capability this catalog cannot yet
certify as correct, only as present. This is the single most important
finding of this reconciliation pass for whoever reopens Phase 5's own
Peter→Gwen→Kathy cycle next.

### Phase 6 — Ví và lương
**Xong khi:** "Test EC-05, EC-14, EC-15, EC-18, EC-31, EC-41 qua."
**Gate:** TC-EC-05, TC-EC-14, TC-EC-15, TC-EC-18, TC-EC-31, TC-EC-41 (hard
requirement per §12), plus TC-UNIT-027–030, TC-FLOW-009. All **Planned.**

### Phase 7 — Tình huống biên còn lại
**Xong khi:** "Đủ 46 test ec-XX qua."
**Gate:** every TC-EC-* row in group 3 not already gated by an earlier phase
(i.e. everything except TC-EC-23/25-26/09-11/17/05/14/15/18/31/41/04/13/19/10,
which earlier phases already gate) — but per §12's literal wording, *all 46*
must be green by the end of Phase 7 regardless of which phase first made each
one pass. Plus TC-UNIT-031–032, TC-SEC-006–007, TC-FLOW-018–019. All
**Planned.**

### Phase 8 — Phát hành
**Xong khi:** "Cài trên máy Windows sạch và chạy được kịch bản Thuế."
**Gate:** TC-NF-007, TC-NF-008, TC-NF-009 (the literal Thuế-on-clean-machine
bar), plus every gate from Phases 1–7 must still be green (release doesn't
get to regress earlier phases). All **Planned.**

---

## 8. GenOffice direct-edit feature-completeness checklist (Bob→Gwen→Kathy loop, started 2026-12-11)

This is a separate checklist from groups 1–7 above — it does not map to a
SPEC.md §12 phase gate; it maps to the **Bob→Gwen→Kathy gated loop**
documented in `CLAUDE.md`'s "Bob — GenOffice direct-edit implementer"
section, whose own gate is "all four of Word/Excel/PowerPoint/PDF ≥90%
genoffice feature-completeness, independently measured." Built fresh this
round (Round 1) by reading genoffice's own real editor-app source
(`apps/html`, `apps/sheets`, `apps/slides`, `apps/pdf` in
`https://github.com/genspark-ai/genoffice.git`, cloned to a scratch location
outside this repo and deleted when done — never vendored, never committed).
Per-type `% = implemented / total checklist items`, computed below each
table. IDs are stable across rounds; new items get appended, not renumbered.

**Important finding, stated explicitly because it affects how "Word" should
be measured going forward:** genoffice's `apps/html` is its web-page/HTML
document builder (`document/ops.ts`'s `str_replace`/`insert_html`/
`set_style` vocabulary, `Ribbon.tsx`'s heading/list/table/button/image/
divider/section inserts, AI panel/brief-writer/page-writer) — it is **not**
a `.docx` word-processor UI the way `apps/sheets`/`apps/slides`/`apps/pdf`
are real analogs of Excel/PowerPoint/PDF. Mazentas's Word screen edits real
`.docx` bytes through the already-vendored `docx-engine`, which has its own,
separate, much richer real capability surface (confirmed by directory
listing: `compare.ts`/`compare-ppr.ts`/`compare-story.ts` for track changes,
`notes.ts` for comments, `list-markers.ts` for bulleted/numbered lists,
`picture-paragraph-revision.ts`, `mail-merge.ts`, etc. — all already
vendored, none yet exposed by the UI). The Word checklist below is therefore
built from **`docx-engine`'s own real OOXML capability surface** (what a
real `.docx` can carry and what genoffice's vendored engine already parses/
writes), not from `apps/html`'s page-builder ribbon — `apps/html` is cited
only for the handful of items (bold/italic/underline/font/list/table/image
presence as ribbon concepts) that genuinely transfer. Bob's own Round-1
report read `apps/html` under the same assumption the original mission
statement made; this correction doesn't change anything he built, only how
his next round's checklist should be read.

### 8.1 Word (.docx) — genoffice/docx-engine capability checklist

| # | Capability | Genoffice/docx-engine source | Status | Test backing |
|---|---|---|---|---|
| 1 | Typing/editing text content | real browser `contentEditable` (Electron renderer = Chromium) | **Implemented** | `tests/unit/file-service-direct-edit.spec.ts` |
| 2 | Bold toggle on selection | `docx-engine` `Run.bold` / `<w:b/>` | **Implemented** | `tests/unit/file-service-direct-edit.spec.ts` |
| 3 | Italic toggle on selection | `Run.italic` / `<w:i/>` | **Implemented** | `tests/unit/file-service-direct-edit.spec.ts` |
| 4 | Underline toggle on selection | `Run.underline` / `<w:u>` | **Implemented** | `tests/unit/file-service-direct-edit.spec.ts` |
| 5 | Font-family change on selection | `Run.font` / `<w:rFonts>` | **Implemented** | `tests/unit/file-service-direct-edit-word-font-align.spec.ts` (new this round — this layer had zero test coverage before) |
| 6 | Font-size change on selection | `Run.sizeHalfPoints` / `<w:sz>` | **Implemented** | `tests/unit/file-service-direct-edit-word-font-align.spec.ts` (new this round) |
| 7 | Paragraph alignment (left/center/right) | `Block.format.align` / `<w:jc>` | **Implemented** | `tests/unit/file-service-direct-edit-word-font-align.spec.ts` (new this round) |
| 8 | Save round-trip to real `.docx` bytes | `parseDocx`/`saveDocx` | **Implemented** | `tests/unit/file-service-direct-edit.spec.ts` |
| 9 | Ctrl+S keyboard save shortcut | n/a (app-level convention) | **Implemented** | code-read only (`EditorScreen.tsx`'s `onKeyDown` wiring to `handleSave()`); no dedicated test, no independent live run by Gwen yet (unchanged this round — Word wasn't touched by Bob or re-verified by Gwen Round 2, see §8.5) |
| 10 | Version history (view/restore past versions) | n/a (app-level feature, pre-existing) | **Implemented** | `tests/unit/file-service-versions.spec.ts` (pre-existing coverage, not this round's) |
| 11 | Full justify alignment (4th `<w:jc w:val="both">` state) | `docx-engine` supports `'both'` in `ParagraphAlign`'s own doc comment | **Missing** | none |
| 12 | Bulleted/numbered list | `list-markers.ts` (vendored, unexposed) | **Implemented** — Round 6: `EditorScreen.tsx`'s `toggleList()` (real bullet/number ribbon buttons) + `FileService.resolveListNumbering()`/`paraPprXml()` (real `word/numbering.xml` append, real `<w:numPr>`). Round 6 also found and fixed a real bug: this Electron/Chromium build's `execCommand('insertUnorderedList'/'insertOrderedList')` nests the new `<ul>`/`<ol>` *inside* the existing top-level `<p>` instead of replacing it, which `serializeEditableDoc()`/`paragraphIndexOfNode()` can't see, silently dropping the list on save — fixed via `normalizeListNesting()`. Independently verified by Gwen Round 6: re-read `normalizeListNesting()`/`toggleList()` in `EditorScreen.tsx` directly (matches the claim — doc comments, unwrap logic, and the real `execCommand` nesting behavior all check out); ran `tests/unit/file-service-direct-edit-word-lists-comments.spec.ts` directly (4/4 pass); rebuilt the packaged app fresh (`rm -rf .vite out && npm run package`) and ran `tests/e2e/editor-word-lists-comments.spec.ts` directly against it (2/2 pass, including the real `<w:numPr>`-survives-a-relaunch assertion) | `tests/unit/file-service-direct-edit-word-lists-comments.spec.ts`; `tests/e2e/editor-word-lists-comments.spec.ts` |
| 13 | Paragraph style presets (Normal/Heading 1) | `parse-styles.ts` (vendored, unexposed) | **Missing** (2 inert "AaBb" buttons) | none |
| 14 | Track-changes model for the boss's own direct edits (insert/delete marks, accept/reject) | `compare.ts`/`compare-ppr.ts`/`compare-story.ts` (vendored, unexposed for direct edits — the existing insert/delete diff preview only ever renders an *AI* `change_set`, never a manual edit) | **Missing** (inert "Theo dõi sửa" button) | none |
| 15 | Comments | `notes.ts` (vendored, unexposed) | **Implemented** — Round 6: `EditorScreen.tsx`'s `CommentsPanel`/`handleAddComment()` (real "Ghi chú" panel, anchored to the caret's own paragraph via `activeParagraphIndex`) + `FileService.saveDocument()`'s `docxCommentDtos()`/`commentRangeXml()` (real `<w:commentRangeStart>`/`<w:commentRangeEnd>`/`<w:commentReference>` XML, real `word/comments.xml`, read back via `docx-engine`'s own `CommentInfo`). Independently verified by Gwen Round 6: ran `tests/unit/file-service-direct-edit-word-lists-comments.spec.ts` directly (4/4 pass, shared file with item 12 above); rebuilt the packaged app fresh and ran `tests/e2e/editor-word-lists-comments.spec.ts` directly (2/2 pass, including the real `word/comments.xml` + `<w:commentReference>`-survives-a-relaunch assertion) | `tests/unit/file-service-direct-edit-word-lists-comments.spec.ts`; `tests/e2e/editor-word-lists-comments.spec.ts` |
| 16 | Table insert/edit | `docx-engine` table support exists for read/preserve (`buildDirectEditSaveBlocks`'s own table-preservation branch); no insert/edit UI | **Missing** | none |
| 17 | Image insert/edit | not wired | **Missing** | none |
| 18 | Team-mention ("Đội") insert | app-level convention, not a `docx-engine` concern | **Missing** (inert button) | none |
| 19 | Paste-with-formatting toolbar action ("Dán") | app-level convention | **Missing** (inert button; native Ctrl+V into the `contentEditable` surface was not separately verified this round) | none |
| 20 | Strikethrough formatting | `docx-engine` run-level strike support (OOXML `<w:strike>`) exists at the parser; no UI control | **Missing** | none |

**Word: 12/20 = 60%.** (Up from Round 5's 10/20 = 50% — Round 6 shipped items
12/15, both independently verified live by Gwen this round, including the
real list-nesting bug Round 6 found and fixed. See §8.8 below.)

### 8.2 Excel (.xlsx) — genoffice `apps/sheets` (Univer-based) capability checklist

| # | Capability | Genoffice source | Status | Test backing |
|---|---|---|---|---|
| 1 | Click selects a cell (Ready mode) | `cell-mode.ts` | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("click selects…") — Round 2: independently live-verified by Gwen (real `page.mouse` click against the real rendered `.mz-ed-grid`, not just code-read/cross-checked against Bob's own disclosed script anymore) |
| 2 | Double-click or F2 opens in-place edit, caret inside existing text (Edit mode) | `cell-mode.ts` | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("double-click opens in-place edit…") — Round 2: independently live-verified |
| 3 | Typing a printable character opens replace-mode edit (Enter mode) | `cell-mode.ts` | **Implemented** — Round 3: Bob added the missing `e.preventDefault()` to `onGridKeyDown`'s printable-character branch (one-line fix, matching the `Enter`/`F2`/arrow-key branches immediately above it). **Independently re-verified by Gwen Round 3**: re-read the fixed line in `ExcelGrid.tsx` directly, rebuilt the packaged app fresh (`npm run package`), and ran `tests/e2e/editor-excel-cell-interaction.spec.ts` directly — the previously-red "typing a printable character…" test now passes, 4/4 in that file. The Round 2 bug (character doubled, e.g. `z` → `zz`) is confirmed genuinely fixed, not just claimed. | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("typing a printable character…") — now passes; re-run directly by Gwen Round 3, 4/4 |
| 4 | Enter commits the edit and moves selection down a row | `cell-mode.ts` interaction shape | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("Enter commits…") — Round 2: independently live-verified, including a real on-disk byte re-read after commit |
| 5 | Tab commits the edit and moves selection right | same | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("Enter commits…", same test) — Round 2: independently live-verified |
| 6 | Escape cancels edit, restores pre-edit value | same | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("double-click opens in-place edit… Escape cancels…") — Round 2: independently live-verified, including confirming no write landed on disk |
| 7 | Blur commits the edit | same | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("Enter commits…", same test, blur-commit case) — Round 2: independently live-verified |
| 8 | Arrow-key navigation in Ready mode | `data-tools-actions.ts` navigation conventions | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` ("click selects…", same test) — Round 2: independently live-verified |
| 9 | Address box shows the selected cell, A1-style | `data-tools-actions.ts`'s `activeCellLabel` | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` (asserted throughout) — Round 2: independently live-verified |
| 10 | Real column letters (A, B, C…)/1-based row numbers | `data-tools-actions.ts`'s `columnLetter` | **Implemented** | `tests/e2e/editor-excel-cell-interaction.spec.ts` (asserted throughout) — Round 2: independently live-verified |
| 11 | Save round-trip to real `.xlsx` bytes | `xlsx-gateway`'s `applyCellEditsToXlsx` | **Implemented** | `tests/unit/file-service-direct-edit-excel.spec.ts`; also re-confirmed live via real on-disk byte reads in `tests/e2e/editor-excel-cell-interaction.spec.ts` this round |
| 12 | Name Box "Go To" — jump to an arbitrary cell/range reference | `goto.ts`/`GoToDialog.tsx`, `data-tools-actions.ts`'s `resolveGoToRef` | **Missing** | none |
| 13 | Formula bar / formula entry and evaluation (`=SUM(...)`) | `function-catalog.ts`, `formula-*.ts` (dozens of files) | **Implemented (entry/display only, no evaluation)** — Round 3: `FileContent.grid.formulas` sparse overlay (built from `readBasicWorkbook()`'s `CellState.formula`, not `readSheetRows()`'s cached-value-only read), a real `.mz-ed-grid-formula-input` showing/editing the selected cell's real formula text; editing a formula cell now starts from the real formula text (`formulaOrValue()`), not the cached value. Formula *evaluation* while typing (live recalc, autocomplete, cross-ref highlighting) is **not** built — the formula bar reads/writes raw text through the existing `setCellValue` write path only. Independently verified by Gwen Round 3: re-read `FileService.readContent()`'s `excel` branch and `ExcelGrid.tsx`'s formula-bar JSX directly (matches the claim); ran `tests/unit/file-service-grid-formulas.spec.ts` directly (2/2 pass); ran `tests/e2e/editor-excel-formula-bar-range.spec.ts` directly (4/4 pass); **and** independently live-verified with a disposable scratch e2e test using a different, non-A1 formula cell (`D3`, `=SUM(B2:D2)+10`, in a 4-row/4-col fixture Bob never used) — confirmed the formula bar shows the real formula text while the grid cell itself still shows the cached value, then deleted the scratch file. | `tests/unit/file-service-grid-formulas.spec.ts`; `tests/e2e/editor-excel-formula-bar-range.spec.ts` |
| 14 | Multi-cell range selection (shift+click / shift+arrows) | core Univer selection model | **Implemented (selection/highlight only, no range operations)** — Round 3: `rangeEnd` state (`selected` stays the anchor; `rangeEnd` is the opposite corner), shift+click and shift+arrow extend the range, plain click/arrow collapses it; address bar shows a real `"A1:C2"`-style label; `.mz-ed-grid-cell-ranged` highlights every cell in the rectangle except the anchor. Range-level operations (fill, clear, copy/paste, sort/filter) are **not** built — selection/highlight shape only. Independently verified by Gwen Round 3: ran `tests/e2e/editor-excel-formula-bar-range.spec.ts` directly (4/4 pass, covers both shift+click and shift+arrow paths) **and** independently live-verified with a disposable scratch e2e test using a different, non-A1 anchor (anchor `C3`, shift+click to `D4` → a `C3:D4` range) — confirmed the anchor cell itself never carries the `-ranged` class (only `mz-ed-grid-cell-selected`), while the other 3 cells in the rectangle do, and a cell outside the rectangle carries neither; deleted the scratch file after. | `tests/e2e/editor-excel-formula-bar-range.spec.ts` |
| 15 | Cell formatting dialog (fill/border/number format) | `FormatCellsDialog.tsx`/`format-cells.ts` | **Missing** | none |
| 16 | Charts (insert/edit) | `ChartPanels.tsx`, `chart-*.ts` | **Missing** | none |
| 17 | Pivot tables | `PivotDialog.tsx`, `pivot-*.ts` | **Missing** | none |
| 18 | Conditional formatting | `cf-*.ts` (duplicate-key/empty-fast-path/formula-fold/thresholds) | **Missing** | none |
| 19 | Data validation dropdowns | `data-validation-dropdown.tsx` | **Missing** | none |
| 20 | Sheet/worksheet protection (locked-cell gating) | `sheet-protection.ts` | **Missing** | none |
| 21 | Copy/paste cells (clipboard, incl. paste-special) | `clipboard-tsv.ts`, `paste-special.ts` | **Missing** | none |
| 22 | Multiple-sheet-tab switching within one workbook | `sheet-tab-actions.ts` | **Missing** (UI shows exactly one `sheetName`, no tab strip) | none |
| 23 | Undo/redo of cell edits | Univer's own command-stack undo | **Missing** | none |
| 24 | Row/column insert/delete/resize | `insert-delete-cells.ts`, `InsertDeleteCellsDialog.tsx` | **Missing** | none |
| 25 | Canvas-rendered grid engine (vs. a plain HTML `<table>`) | genoffice's real `apps/sheets` is a full `@univerjs/*` canvas-render stack | **Missing** — structural gap, disclosed by Bob as deliberately not transplanted this round | none |

**Excel: 13/25 = 52%.** (Up from Round 2's 10/25 = 40% — Round 3 fixed item 3's
real bug and shipped items 13/14, all three independently verified live by
Gwen this round, not just taken on Bob's own count. See items 3/13/14's own
rows and §8.5.)

### 8.3 PowerPoint (.pptx) — genoffice `apps/slides` (Konva-based) capability checklist

| # | Capability | Genoffice source | Status | Test backing |
|---|---|---|---|---|
| 1 | Visual slide canvas, every element positioned by its real EMU geometry | `pptx-render`'s `RenderTree`, `konva-adapter.ts` | **Implemented** | `tests/unit/file-service-direct-edit-pptx.spec.ts` (geometry assertions) |
| 2 | Double-click opens a text-edit overlay sized/positioned to the element | `dblclick-action.ts`, `active-edit.ts`, `.slide-text-editor` | **Implemented** | `tests/e2e/editor-pptx-text-interaction.spec.ts` ("double-click opens a text-edit overlay…") — Round 2: independently live-verified (real bounding-box comparison between the element and its overlay, real existing-text caret check), not just code-read/cross-checked anymore + `tests/unit/file-service-direct-edit-pptx.spec.ts` (save side) |
| 3 | Blur commits the edited text | `active-edit.ts`'s `flushActiveEdit` | **Implemented** | `tests/unit/file-service-direct-edit-pptx.spec.ts` (data/write-path); also `tests/e2e/editor-pptx-text-interaction.spec.ts` ("blur commits the edited text…") — Round 2: independently live-verified end to end (real overlay → real blur → real on-disk bytes re-read) |
| 4 | Escape cancels an in-progress edit | app-level convention | **Implemented** | `tests/e2e/editor-pptx-text-interaction.spec.ts` ("Escape cancels an in-progress edit…") — Round 2: independently live-verified, including confirming no write landed on disk |
| 5 | Save round-trip to real `.pptx` bytes | `pptx-engine`'s `applySlideTextEdit`/`savePptx` | **Implemented** | `tests/unit/file-service-direct-edit-pptx.spec.ts` |
| 6 | Bold/italic style reflected visually on rendered text elements | `pptx-render` run styling | **Implemented** | `tests/unit/file-service-direct-edit-pptx.spec.ts` (data); `tests/e2e/editor-pptx-text-interaction.spec.ts` ("bold/italic/right-alignment reflected visually…") — Round 2: independently live-verified via real `getComputedStyle` on the rendered element, not just code-read anymore |
| 7 | Text alignment reflected visually | `pptx-render`/`SlideElement.align` | **Implemented** | `tests/e2e/editor-pptx-text-interaction.spec.ts` ("bold/italic/right-alignment reflected visually…", same test) — Round 2: independently live-verified via real `getComputedStyle` |
| 8 | Picture elements rendered in their real box (even if not the real image) | `pptx-render`'s `PictureRenderNode` | **Implemented** (placeholder box, not the decoded image) | none |
| 9 | Non-text shape elements rendered in their real box | `pptx-render`'s `ShapeRenderNode` | **Implemented** (generic box) | none |
| 10 | Multiple slides rendered in sequence | `SlideCanvas`/`SlideThumb` | **Implemented** | `tests/unit/file-service-direct-edit-pptx.spec.ts` (single-slide fixture only; multi-slide not covered) |
| 11 | Editing more than one text element per slide | genoffice allows editing every text-bearing element | **Implemented** — Round 4: `FileService.slideLayoutOf()` now marks every top-level text/shape element carrying real text as `editable: true` (not just the first), confirmed by reading `apps/slides/src/renderer/dblclick-action.ts`'s own `dblClickActionFor()` directly (returns `{kind:'editText'}` for *any* node with `ctx.editable`, addressed by its own `sourceId` in `active-edit.ts`). `applySlideTextEdit()`'s new optional `elementIndex` targets `slide.elements[elementIndex]` directly; `SlideCanvas.tsx`'s per-element `onDoubleClick` guard now has a real second editable element to reach. Independently verified by Gwen Round 4: re-read `slideLayoutOf()`/`applySlideTextEdit()`/`SlideCanvas.tsx` directly against the claim (matches); ran `tests/unit/file-service-pptx-multi-element-edit.spec.ts` directly (5/5 pass) and `tests/e2e/editor-pptx-multi-element-format.spec.ts` directly (2/2 pass, real packaged-app run); **and** independently live-verified with a disposable scratch e2e test exercising a scenario neither of Bob's own files covers — editing the *second* element, then the *first* element, in the same open session (two sequential direct-edit saves) — confirmed no stale cross-talk between the two saves, both elements' final text and on-disk bytes correct; deleted the scratch file after. | `tests/unit/file-service-pptx-multi-element-edit.spec.ts`; `tests/e2e/editor-pptx-multi-element-format.spec.ts` |
| 12 | Editing shape/picture/table element content | `table-actions.ts`, picture/shape edit actions | **Missing** | none |
| 13 | Real picture rendering (decoded image, not a placeholder box) | `image-loader.ts`, `picture-*.ts` | **Missing** | none |
| 14 | Table element rendering/editing on the canvas | `table-actions.ts`, `TableRenderNode` | **Missing** | none |
| 15 | Entrance/exit animations | `animation-actions.ts`, `anim-*.ts` | **Missing** | none |
| 16 | Slide transitions | `animation-actions.ts`'s `applyTransition` | **Missing** | none |
| 17 | Slide-show/presentation full-screen playback | `components/SlideShowView.tsx` | **Missing** | none |
| 18 | Add/delete/reorder slides | `slide-actions.ts` | **Missing** | none |
| 19 | Charts on slides | `ChartBody.tsx`, `chart-pick.ts` | **Missing** | none |
| 20 | Real Konva-canvas rendering (vs. plain positioned `<div>`s) | `react-konva`, `konva-adapter.ts` | **Missing** — structural gap, disclosed by Bob as deliberately not transplanted this round | none |
| 21 | Font-family editing control while editing text | `RibbonHomeTab.tsx`'s font controls, `font-manager.ts` | **Implemented (fixed small list, not genoffice's full OS-font-catalog search)** — Round 4: `SlideCanvas.tsx`'s new floating `.mz-ed-slide-fmt-select`, reusing the same `FONT_FAMILIES`-style fixed list Word's own control already shows (genoffice's own `fontFamilies`/`systemFontFamilies`/`isSymbolFontFamily` catalog/search was judged out of scope this round, disclosed by Bob). Independently verified by Gwen Round 4: read the control's JSX directly; ran both of Bob's own new test files (5/5 unit, 2/2 e2e, the e2e one driving a real `<select>` change and confirming `fontFamily: 'Georgia'` round-trips to real `.pptx` bytes); read `generate.ts`'s `patchRunProps`/`fontSlotsXml` branches directly and confirmed the `fontImplicit`/`latinFont`/`eaFont`-clearing fix in `runOverrides()` is genuinely necessary and correct for the font-patch branch to ever fire. | `tests/unit/file-service-pptx-multi-element-edit.spec.ts`; `tests/e2e/editor-pptx-multi-element-format.spec.ts` |
| 22 | Inline bold/italic/bullet formatting while editing text | `RibbonHomeTab.tsx` | **Implemented (bold/italic only, no bullet)** — Round 4: `SlideCanvas.tsx`'s new `.mz-ed-slide-el-toolbar` floating Bold/Italic toggle buttons, ported from genoffice's own real `RibbonHomeTab.tsx` `onMouseDown`+`preventDefault` pattern (confirmed by reading that file directly — the real reason clicking the buttons never blurs the active edit). Bullet/list formatting is **not** built this round (disclosed by Bob; no checklist item here claims it). This item also surfaced and fixed a genuine bug in `pptx-engine`'s own vendored write path (`generate.ts`'s `patchRunProps()` silently no-opping an explicit `bold`/`italic`/`fontFamily` override when the parsed run's own `*Implicit` flag was still set) — independently confirmed by Gwen Round 4 by reading `patchRunProps`/`setBoolAttr` calls and the `fontFamily && !fontImplicit && !latinFont && !eaFont` font-patch guard directly in `generate.ts`; the fix (`runOverrides()` clearing exactly the matching `*Implicit` flag only for a field the edit actually touches) is correct and narrowly scoped. Independently live-verified beyond Bob's own two test files with a disposable scratch e2e test toggling Italic **OFF** on a run that already carried explicit `italic: true` (a different `patchRunProps` branch — writing `i="0"` rather than omitting the attribute — that neither of Bob's own tests exercises, since both only ever toggle formatting ON) — confirmed the toolbar's own initial toggle state correctly reflects the element's real current italic=true before any click, the live `getComputedStyle` reflects `normal` immediately after toggling off, and the saved `.pptx` bytes genuinely carry `italic: false` on that run after commit; deleted the scratch file after. | `tests/unit/file-service-pptx-multi-element-edit.spec.ts`; `tests/e2e/editor-pptx-multi-element-format.spec.ts` |

**PowerPoint: 13/22 ≈ 59.1%.** (Up from Round 3's 10/22 = 45.5% — Round 4
shipped items 11/21/22, all three independently verified live by Gwen this
round, including two scratch-tested scenarios beyond Bob's own two new test
files. See §8.6 below.)

### 8.4 PDF — genoffice `apps/pdf` (pdf.js-based) capability checklist

| # | Capability | Genoffice source | Status | Test backing |
|---|---|---|---|---|
| 1 | Real page rendering (vs. text-only extraction) | genoffice's own reference is `PdfPage.tsx`/`pdfjs-dist`; this app's own real substitute is `pdf2docx`'s own PDFium wrapper (`extract.renderPageByIndexPng`), per Bob's own disclosed "adapt, don't transplant" call — see §8's own intro note above this table for why that still counts, same reasoning as Word's `docx-engine` substitution for `apps/html` | **Implemented** | `tests/unit/file-service-pdf-render.spec.ts` (real PNG magic-byte check, real positive pixel dimensions, non-PDF-file rejection) — Gwen Round 2: ran this file directly (4/4 pass). **Round 5: the interactive-UI claim is now finally backed by a kept, committed e2e spec** — `tests/e2e/editor-pdf-viewer.spec.ts`'s first test, independently re-run by Gwen Round 5 against a freshly-rebuilt packaged app (real `data:image/png;base64,` `<img>` src, not a placeholder) — 3/3 pass in that file, closing the "code-read plus disclosed-then-deleted script" caveat that survived Rounds 2–4 |
| 2 | Page thumbnails / page navigation | `PdfThumb.tsx` | **Implemented** | `PdfViewer.tsx`'s lazy-rendered thumbnail rail + prev/next buttons + scroll-position tracking. **Round 5: now backed by the same kept `tests/e2e/editor-pdf-viewer.spec.ts`** (real click-through: thumbnail rail shows exactly 2 thumbnails for a 2-page fixture, clicking the second navigates the main view, prev/next buttons also real-navigate) — independently re-run by Gwen Round 5, 3/3 pass in that file. No longer resting on a disposable-then-deleted script, the open gap every prior round (2, 3, 4) carried forward |
| 3 | Text search across the document | `search.ts` | **Implemented (case-insensitive only — no case-sensitive/whole-word toggles, disclosed scope cut)** — Round 5: `FileService.searchPdfText()` walks `pdf2docx`'s own real PDFium char-level extraction (`extract.extractPage`'s `PdfChar[]`) per page, groups matched chars into one rect per text line (mirroring genoffice's own `search.ts` `rangeRects()` per-item grouping), and `PdfViewer.tsx` adds the real search bar/toggle/highlight-overlay UI (`.mz-ed-pdf-search-bar`, `.mz-ed-pdf-search-hit`/`-cur`), ported shape from genoffice's own real `apps/pdf/src/renderer/App.tsx` (floating top-right search panel, 200ms debounce, wrap-around stepping, auto-scroll-to-match). Independently verified by Gwen Round 5: read `FileService.searchPdfText()` and `PdfViewer.tsx` directly end to end (matches the claim, no stub); ran `tests/unit/file-service-pdf-search.spec.ts` directly (5/5 pass); ran the new kept `tests/e2e/editor-pdf-viewer.spec.ts` directly against a freshly-rebuilt packaged app (3/3 pass, including the cross-page wrap-around stepping test); **plus** an independent disposable scratch e2e test (deleted after) covering two scenarios neither of Bob's own files exercises — closing the search panel via the toolbar toggle (not Escape) then reopening it (confirmed the typed query text survives and the match count automatically re-populates via the debounced effect re-firing, without retyping) and Enter/Shift+Enter stepping forward/backward through results from the input itself (both correct) — 1/1 pass, no bug found. | `tests/unit/file-service-pdf-search.spec.ts`; `tests/e2e/editor-pdf-viewer.spec.ts` |
| 4 | Annotations (highlight/underline/squiggly/strikeout) | `annotations.ts`, `MARKUP_COLORS` | **Missing** | none |
| 5 | Threaded comments on the document | `CommentsPanel.tsx`, `note-threads.ts` | **Missing** | none |
| 6 | Form-field detection and fill | `FormLayer.tsx`, `form-detect.ts`, `form-catalog.ts` | **Missing** | none |
| 7 | Redaction (mark + burn-in) | `RedactionLayer.tsx` | **Missing** | none |
| 8 | Digital/drawn/typed signature | `SignatureDialog.tsx`, `CertSignDialog.tsx` | **Missing** | none |
| 9 | In-place text editing on existing PDF text runs | `text-edit-preview.tsx`, `edit-ops/ops.ts` | **Missing** | none |
| 10 | Printing / print preview | `PrintDialog.tsx`, `PrintPreview.tsx` | **Missing** | none |
| 11 | Zoom / pan | `view-state.ts`, `hand-pan.ts` | **Implemented** (zoom only — no pan/hand-drag this round, disclosed by Bob) | `tests/unit/file-service-pdf-render.spec.ts` ("a higher scale renders larger real pixel dimensions…", real PDFium re-render, not a CSS-only scale) — Gwen Round 2: ran this test directly. **Round 5: the zoom-button UI claim is now backed by the kept `tests/e2e/editor-pdf-viewer.spec.ts`** (real `naturalWidth` queried before/after two zoom-in clicks, confirmed to grow — a genuine re-render, not a CSS-only scale) — independently re-run by Gwen Round 5, 3/3 pass in that file, closing the carried-forward caveat from items 1/2 |
| 12 | Outline/bookmarks panel | `OutlinePanel.tsx`, `heading-outline.ts` | **Implemented** — Round 6: `src/main/services/pdf-outline.ts` (new file, real PDFium native bookmark-tree walk — `FPDFBookmark_GetFirstChild`/`GetNextSibling`/`GetTitle`/`GetDest`/`GetAction` — substituting for genoffice's own `pdf.js`-based `getOutline()`, same "adapt, don't transplant" engine-substitution shape items 1/2/3/11 already use) + `FileService.getPdfOutline()` + `PdfViewer.tsx`'s new outline/bookmarks sidebar tab (`OutlineTree`, `sidebarTab` state, 📑 toolbar toggle). Round 6 also found and fixed a real navigation race: clicking a bookmark to the last (short) page clamps `scrollTop` a few px short of that page's `offsetTop`, so the old `offsetTop <= scrollTop + 10` page-detection check kept reporting the previous page and silently overwrote the correct `setCurrentPage()` call moments after it ran — fixed by comparing against the viewport's own vertical midpoint instead. Independently verified by Gwen Round 6: re-read `pdf-outline.ts`/`FileService.getPdfOutline()`/`PdfViewer.tsx`'s `onScroll` fix directly (matches the claim, real PDFium calls, not a stub); ran `tests/unit/file-service-pdf-outline.spec.ts` directly (5/5 pass); rebuilt the packaged app fresh (`rm -rf .vite out && npm run package`) and ran `tests/e2e/editor-pdf-outline.spec.ts` directly against it (2/2 pass, including the bookmark-click-navigates-to-the-right-page assertion that exercises the exact race the fix addresses) | `tests/unit/file-service-pdf-outline.spec.ts`; `tests/e2e/editor-pdf-outline.spec.ts` |
| 13 | Any editing capability at all (page ops, image edit, static form fill) | `edit-ops/ops.ts`, `ImageEditLayer.tsx`, `static-form-fill.ts` | **Missing** | none |

**PDF: 5/13 ≈ 38.5%.** (Up from Round 5's 4/13 ≈ 30.8% — Round 6 shipped item
12, independently verified live by Gwen this round, including the real
scroll-race navigation bug Round 6 found and fixed. See §8.8 below.)

### 8.5 Gate status (Round 2, historical — superseded by Round 3 below)

All four percentages are still below the loop's 90% gate — **Word 50%
(unchanged), Excel 40% (down from Round 1's reported 44% — see below, not a
code regression), PowerPoint ≈45.5% (unchanged), PDF ≈23.1% (up from 0%).**
Per the loop rule, Kathy does not run this round; this measurement goes
straight back to Bob. See `docs/TEST_RESULTS.md`'s "Bob→Gwen→Kathy loop
(GenOffice direct-edit) — Round 2 (Gwen)" section for full detail and the
prioritized Round 3 recommendation.

**Why Excel's measured percentage went down even though Bob didn't touch
Excel this round:** Round 1's 44% rested on code-reading `ExcelGrid.tsx`
plus cross-checking Bob's own disclosed, since-deleted live Playwright
script — never an independent live run by Gwen herself. This round, per the
coordinator's own instruction to close that exact gap, Gwen built
`tests/e2e/editor-excel-cell-interaction.spec.ts` and drove the real
rendered grid directly. Items 1/2/4/5/6/7/8/9/10 all held up under
independent live verification. Item 3 ("typing a printable character opens
replace-mode edit") did not — see its own table row above for the real bug
found. The corrected 40% is a more accurate number, not a regression in the
app itself.

**PowerPoint's own 4 previously-"code-read only"/"data only" items (2, 3, 4,
6, 7) were also independently live-verified this round** via
`tests/e2e/editor-pptx-text-interaction.spec.ts` and all held up exactly as
claimed — no PowerPoint bugs found, percentage unchanged at ≈45.5%, but with
materially stronger evidence behind it now (own column text updated per
item above).

**PDF's own items 1/2/11 are backed by Bob's new
`tests/unit/file-service-pdf-render.spec.ts` (run directly by Gwen this
round, 4/4 pass) and by code-reading `PdfViewer.tsx`/`FileService.renderPdfPage()`,
but items 2 and 11's own interactive-UI claims (thumbnail/page-nav clicks,
the zoom button's live effect) were not independently re-driven live by
Gwen this round** — budget went to closing Excel/PowerPoint's own
longer-standing gap instead, per the coordinator's own framing of this
round's priorities. This is PDF's own leftover caveat for a future round to
close, the same way Excel/PowerPoint's leftover caveat just got closed this
round.

### 8.5b Gate status (Round 3 — current)

**Word 50% (unchanged, 10/20), Excel 52% (up from 40%, 13/25), PowerPoint
≈45.5% (unchanged, 10/22), PDF ≈23.1% (unchanged, 3/13).** All four remain
below the loop's 90% gate — **Kathy does not run this round**; this
measurement goes straight back to Bob, per the loop rule. See
`docs/TEST_RESULTS.md`'s "Bob→Gwen→Kathy loop (GenOffice direct-edit) —
Round 3 (Gwen)" section for full detail, independent-verification notes, and
the prioritized Round 4 recommendation (made with the 5-round cap in mind —
Round 4 is the second-to-last round).

**What changed and how Gwen independently confirmed it, this round:**
- **Excel item 3** (typing-doubles-character bug): re-read the fixed line in
  `ExcelGrid.tsx`'s `onGridKeyDown` directly (the missing `e.preventDefault()`
  is genuinely present now); rebuilt the packaged app fresh (`npm run
  package`, not reusing a stale build) and ran `tests/e2e/editor-excel-cell-interaction.spec.ts`
  directly — 4/4 pass, including the previously-red test. **Implemented**,
  confirmed, not just claimed.
- **Excel items 13 (formula bar) and 14 (range selection)**: re-read
  `FileService.readContent()`'s new `parseA1Address()`/`formulas` build and
  `ExcelGrid.tsx`'s formula-bar/range-selection JSX directly against Bob's
  own description — matches. Ran `tests/unit/file-service-grid-formulas.spec.ts`
  (2/2 pass) and `tests/e2e/editor-excel-formula-bar-range.spec.ts` (4/4
  pass) directly. **Additionally wrote and ran a disposable scratch e2e spec
  of my own** (`tests/e2e/_gwen-round3-excel-scratch-verify.spec.ts`, deleted
  after, confirmed via directory listing it's gone) exercising scenarios
  neither of Bob's own test files covers: a formula cell *not* at A1 (`D3`,
  `=SUM(B2:D2)+10`, in a fixture with values starting at row/col B2) and a
  3x3 range anchored away from A1 (`C3` → shift+click `D4`), specifically to
  confirm the formula bar reads the right cell's formula regardless of
  position, and that the anchor cell never carries the `-ranged` highlight
  class (only `mz-ed-grid-cell-selected`) while the other cells in the
  rectangle do — both passed clean on the real rendered UI, first run.
- **Word/PowerPoint unchanged, independently re-confirmed, not just assumed
  from Bob's claim**: re-ran `tests/e2e/editor-pptx-text-interaction.spec.ts`,
  `editor-direct-edit-save.spec.ts`, `editor-pending-change-card.spec.ts`,
  `folder-tree-editor.spec.ts` directly (12/12 pass) — same files, same
  results as Bob's own disclosed Round 3 re-run, now independently confirmed
  by Gwen too.
- **PDF unchanged at 23.1%, caveat on items 1/2/11's interactive-UI claims
  NOT independently closed by Gwen this round** — Bob reports closing it
  himself via a disposable scratch spec (deleted after), but per this
  round's own instructions Gwen's live-verification budget went to Excel;
  confirmed via directory listing that no PDF e2e spec file exists in the
  repo at all (kept or otherwise) — this item's interactive-UI claim has
  never once rested on a committed, re-runnable test, only two different
  rounds' own code-read-plus-disclosed-then-deleted-script pattern. This is
  the single largest remaining trust gap across all four types' own
  checklists.
- **Full suite re-run, independently, before and after the above**: `npm run
  typecheck` clean, `npm run lint` clean, `npm test` → **181 passed, 3
  failed, out of 184** (identical to Bob's own reported number, same 3
  pre-existing `propose-edit-ops-shape-bug.spec.ts` failures — Peter's bug,
  confirmed still untouched), `npx playwright test` (full e2e suite) → **83
  passed, 0 failed, out of 83**.

**Prioritized recommendation for Bob's Round 4 (2 rounds remain after this
one, including Round 4 — the priority list below is scoped accordingly, not
"whatever's cheapest"):**
1. **PDF and PowerPoint are the two laggards (23.1% and ≈45.5%) and the loop
   caps at 5 rounds — Round 4 should be the round that moves PDF's real
   percentage, not just closes its live-verification caveat again.** PDF's
   own next-cheapest real capability per Bob's own Round 3 report is text
   selection/search via `pdf2docx`'s own real char-level extraction
   (`extract.extractPage`) — that's one new checklist item (3) at minimum;
   in-place text editing (item 9) or annotations (item 4) would each add
   another if time allows within the round. Realistically, with only Round 4
   and Round 5 left, PDF reaching anywhere near 90% (12/13 items) is not
   achievable — the honest goal for these last 2 rounds is moving PDF's
   *count* up meaningfully (e.g. 3→5-6 of 13), not hitting the gate.
2. **PowerPoint's multi-element editing + inline formatting on the edit
   overlay** (items 11, 21-22, Gwen's own Round 1/2 priority, still untouched
   three rounds running) — the next-cheapest PowerPoint win, and currently
   the only one of the four types with zero Round 3 attention at all.
3. **If Bob picks up PDF's own interactive-UI claims again instead of new
   PDF capability, that is not new progress toward the gate** — items 1/2/11
   are already counted "Implemented"; re-verifying the same claim a third
   time without Gwen's own independent confirmation doesn't move the
   percentage. A kept, committed PDF e2e spec file (not another
   disposable-then-deleted script) would at least let Gwen close the caveat
   herself in a future round without spending her own budget writing it from
   scratch — worth doing opportunistically, but not instead of new capability
   given only 2 rounds remain.
4. **Excel's own remaining gaps are now the least urgent of the four**, given
   Excel is the clear leader at 52% — if Bob has spare time within a Round
   4/5 after prioritizing PDF/PowerPoint above, the next-cheapest Excel win
   is still Name Box "Go To" (item 12, a small, self-contained addition) over
   the structurally larger items (charts, pivots, conditional formatting, the
   canvas-rendered grid engine itself).

Given the 5-round cap and the current spread (Excel 52%, Word 50%, PowerPoint
≈45.5%, PDF ≈23.1%), reaching 90% on all four by Round 5 is not realistically
achievable — Gwen's own honest assessment, stated now rather than left
implicit, is that the loop will most likely conclude at Round 5 below gate,
the same way the Phase 1-4 Kathy cycle concluded below its own gate on
structural grounds. That is a call for the user/coordinator to make when
Round 5 arrives, not a reason for Bob to stop trying in Round 4.

### 8.6 Gate status (Round 4 — current)

**Word 50% (unchanged, 10/20), Excel 52% (unchanged, 13/25), PowerPoint 59.1%
(up from 45.5%, 13/22), PDF ≈23.1% (unchanged, 3/13).** This round was
PowerPoint-only per Gwen's own Round 3 prioritization — all four numbers
independently re-confirmed or re-measured by Gwen this round, not taken on
Bob's own count. All four remain below the loop's 90% gate — **Kathy does
not run this round**; this measurement goes straight back to Bob, per the
loop rule. See `docs/TEST_RESULTS.md`'s "Bob→Gwen→Kathy loop (GenOffice
direct-edit) — Round 4 (Gwen)" section for full detail, independent-
verification notes (including two disposable scratch e2e tests exercising
scenarios neither of Bob's own two new test files covered), and the
prioritized Round 5 recommendation — made with the 5-round hard cap in mind:
**Round 5 is the last round this loop gets.**

**What changed and how Gwen independently confirmed it, this round:**
- **PowerPoint item 11** (multi-element editing): re-read `slideLayoutOf()`/
  `applySlideTextEdit()`/`SlideCanvas.tsx` directly against genoffice's own
  real `apps/slides/src/renderer/dblclick-action.ts`/`active-edit.ts`
  addressing model (matches Bob's own description); ran
  `tests/unit/file-service-pptx-multi-element-edit.spec.ts` (5/5) and
  `tests/e2e/editor-pptx-multi-element-format.spec.ts` (2/2) directly against
  a freshly-rebuilt packaged app; **plus** an independent scratch e2e test
  editing the second element then the first in the same open session
  (sequential saves) — confirmed no stale cross-talk, both final texts and
  on-disk bytes correct.
- **PowerPoint items 21/22** (inline bold/italic/font-family): read
  `generate.ts`'s `patchRunProps()`/`setBoolAttr`/font-patch guard directly
  and confirmed the real bug Bob found (an explicit override silently no-
  opping when the parsed run's own `*Implicit` flag was still set) is real,
  and that `runOverrides()`'s fix (clearing exactly the matching `*Implicit`
  flag only for a field the edit actually touches) is correct and properly
  scoped — it does not clear an `*Implicit` flag for an untouched field.
  Ran both of Bob's own new test files (covered above); **plus** an
  independent scratch e2e test toggling Italic **OFF** on a run that already
  carried explicit `italic: true` — a different `patchRunProps` branch
  (writes `i="0"` rather than omitting the attribute) that neither of Bob's
  own tests exercises (both only toggle formatting ON) — confirmed the
  toolbar's initial state correctly reflects the real current italic=true,
  the live style updates to `normal` on toggle, and the saved bytes genuinely
  carry `italic: false` after commit.
- **Both scratch files were deleted immediately after their findings were
  folded into this report and into §8.3 above** — confirmed via directory
  listing (`ls tests/e2e/ | grep scratch`) that neither remains in the repo.
- **Word/Excel/PDF unchanged, independently re-confirmed via the full suite,
  not just assumed from Bob's claim of "zero regressions elsewhere"**: full
  `npx playwright test` run (not just the PowerPoint-specific specs) →
  **85 passed, 0 failed, out of 85** — includes `editor-direct-edit-save.spec.ts`,
  `folder-tree-editor.spec.ts` (Word), `editor-excel-cell-interaction.spec.ts`,
  `editor-excel-formula-bar-range.spec.ts` (Excel), all passing unchanged.
  Confirmed via directory listing that still no PDF e2e spec file exists in
  the repo (kept or otherwise) — PDF's own items 1/2/11 interactive-UI claim
  still rests entirely on code-read plus prior rounds' own disclosed-then-
  deleted scripts, never a Gwen-independent or kept test, same open gap as
  Round 3 (not touched this round — Bob's own budget went entirely to
  PowerPoint, which this round's prioritization endorsed).
- **Full suite re-run, independently, before and after the above**: `npm run
  typecheck` clean, `npm run lint` clean, `npm test` → **186 passed, 3
  failed, out of 189** (identical to Bob's own reported number, same 3
  pre-existing `propose-edit-ops-shape-bug.spec.ts` failures — Peter's bug,
  confirmed still untouched), fresh `npm run package` succeeded, `npx
  playwright test` (full e2e suite) → **85 passed, 0 failed, out of 85**.

**Prioritized recommendation for Bob's Round 5 (the hard cap — this is the
last round; no Round 6 regardless of outcome):**

1. **The 90% gate on all four is not reachable in one round — don't spend
   Round 5 chasing it.** Current spread: Excel 52% (13/25), Word 50%
   (10/20), PowerPoint 59.1% (13/22), PDF ≈23.1% (3/13). Even moving every
   remaining Missing item in PowerPoint (the current leader) would require
   9 more items in one round; PDF would need ~9 of its remaining 10. Neither
   is realistic. The honest goal for Round 5 is the same as it's been since
   Round 3: move real numbers up as far as genuinely possible, not hit 90.
2. **PDF is still the clear single laggard (≈23.1%) and has now gone two
   full rounds (3 and 4) without any new capability** — only verification-
   then-PowerPoint, respectively. If Round 5's budget goes mostly to one file
   type, PDF is the highest-value target: its own next-cheapest real win
   (text selection/search via `pdf2docx`'s own real char-level extraction,
   `extract.extractPage`) is unchanged from Round 3's recommendation and
   still untouched. This is also the last chance to give PDF's items 1/2/11
   a kept, committed e2e spec file instead of a disposable-then-deleted
   script — three rounds running now (2, 3, and implicitly 4) without one;
   if Round 5 doesn't add it, PDF's interactive-UI claim will close out this
   entire loop never once backed by a re-runnable test.
3. **If Bob judges PDF's text-search capability too large to land cleanly in
   the final round, Word's bulleted/numbered lists + comments
   (`list-markers.ts`/`notes.ts`, already vendored) is the next-best
   alternative** — it's been the next-cheapest Word win since Round 1 and
   has now gone four rounds untouched at a flat 50%, the single
   longest-stalled recommendation across all four types.
4. **Excel and PowerPoint are now the two strongest performers (52%, 59.1%)
   and should not get Round 5's attention** unless Bob finishes a PDF/Word
   push early with genuine spare capacity — same "lowest priority of the
   four" framing as Round 3/4's own reports.

**Is the 90% gate on all four realistically reachable by Round 5? No —**
stated as plainly as Round 3's report stated it, and unchanged: the spread
after this round (Excel 52%, Word 50%, PowerPoint 59.1%, PDF ≈23.1%) is still
nowhere near 90% on any of the four, let alone all four at once, and a single
remaining round cannot close gaps of that size on even one file type, let
alone four. **The most defensible use of the one remaining round is not
chasing the gate at all — it's closing PDF's own interactive-UI test-coverage
gap (a kept e2e spec, finally) while picking up its cheapest real next
capability (text search), since PDF is both the worst-performing type and the
one with the least trustworthy evidence behind its existing "Implemented"
items.** Gwen expects this loop to conclude at Round 5 below the 90% gate on
all four — the same structural shape the Phase 1-4 Kathy cycle concluded in —
and that conclusion should be reported to the user as such, not treated as a
loop failure requiring a 6th round past the hard cap.

### 8.7 Gate status (Round 5 — FINAL, hard cap, loop concluded)

**Word 50% (unchanged, 10/20), Excel 52% (unchanged, 13/25), PowerPoint 59.1%
(unchanged, 13/22), PDF ≈30.8% (up from 23.1%, 4/13).** Round 5 was PDF-only
per Gwen's own Round 4 prioritization — all four numbers independently
verified by Gwen this round (not taken on Bob's own count): full suite
re-run (`npm run typecheck`/`npm run lint` clean, `npm test` → 191/194,
`npm run package` fresh + `npx playwright test` → 88/88), Bob's two new test
files re-run directly (`tests/unit/file-service-pdf-search.spec.ts` 5/5,
`tests/e2e/editor-pdf-viewer.spec.ts` 3/3), `FileService.searchPdfText()`/
`PdfViewer.tsx` read end to end against the claim, plus an independent
disposable scratch e2e test (1/1 pass, no bug found, deleted after) covering
close-then-reopen query persistence and Enter/Shift+Enter stepping.

**All four remain below the loop's 90% gate — per the loop rule, Kathy is
NOT invoked this round.** Round 5 is this loop's hard cap per `CLAUDE.md`'s
"Bob → Gwen → Kathy gated loop" section — there is no Round 6. This is the
loop's final measurement; see `docs/TEST_RESULTS.md`'s "Bob→Gwen→Kathy loop
(GenOffice direct-edit) — Round 5 (Gwen) — FINAL" section for the full
5-round consolidated summary reported back to the user.

| File type | R1 | R2 | R3 | R4 | R5 (final) | Net Δ |
|---|---|---|---|---|---|---|
| Word | 50% (10/20) | 50% (10/20) | 50% (10/20) | 50% (10/20) | **50% (10/20)** | 0 |
| Excel | 44%→40%* (11/25→10/25) | 40% (10/25) | 52% (13/25) | 52% (13/25) | **52% (13/25)** | +8 (net of the Round 1→2 bug-correction) |
| PowerPoint | ≈45.5% (10/22) | ≈45.5% (10/22) | ≈45.5% (10/22) | 59.1% (13/22) | **59.1% (13/22)** | +13.6 |
| PDF | 0% (0/13) | ≈23.1% (3/13) | ≈23.1% (3/13) | ≈23.1% (3/13) | **≈30.8% (4/13)** | +30.8 |

*Excel's Round 1→2 figure is a correction, not a regression: Round 1's 44%
rested on code-read plus Bob's own disclosed-then-deleted script; Gwen's
Round 2 independent live run found checklist item 3 genuinely broken (the
character-doubling bug), correcting the count to 40% before Bob fixed it in
Round 3.

**Final state of each file type, closing this loop:**
- **Word (50%, 10/20):** untouched across all 5 rounds after Round 1 — the
  single longest-stalled type. Real text/bold/italic/underline/font-family/
  font-size/alignment editing, save round-trip, Ctrl+S, version history all
  implemented; bulleted/numbered lists, paragraph styles, track-changes for
  direct edits, comments, tables, images, team-mention insert, paste-with-
  formatting, and strikethrough remain entirely unbuilt.
- **Excel (52%, 13/25):** cell selection/edit/navigation, formula bar
  (entry/display only, no evaluation), and multi-cell range selection
  (selection/highlight only, no range operations) implemented; Name Box
  "Go To", cell formatting dialog, charts, pivots, conditional formatting,
  data validation, sheet protection, copy/paste, multi-sheet tabs, undo/
  redo, row/column insert/delete/resize, and the canvas-rendered grid engine
  itself (a structural gap, disclosed as not transplanted) remain unbuilt.
- **PowerPoint (59.1%, 13/22), the final leader:** visual canvas, multi-
  element double-click editing, bold/italic/font-family/alignment formatting
  with a real inline toolbar, blur/Escape commit semantics, save round-trip
  implemented (plus a real `pptx-engine` write-path bug found and fixed along
  the way); editing shape/picture/table content, real picture rendering,
  table rendering, animations, transitions, slide-show playback, add/delete/
  reorder slides, charts, bullet formatting, and the real Konva-canvas
  rendering engine (a structural gap, disclosed as not transplanted) remain
  unbuilt.
- **PDF (≈30.8%, 4/13), the final laggard by a wide margin:** real PDFium
  page rendering, thumbnail/page navigation, zoom, and now real text search
  implemented, all four finally backed by a kept, re-runnable e2e spec file
  as of this round (the first PDF capability to ever reach that evidentiary
  bar in this loop); annotations, threaded comments, form-field detection/
  fill, redaction, digital/drawn/typed signatures, in-place text editing,
  printing, outline/bookmarks, and any other editing capability at all
  remain entirely unbuilt.

**Loop conclusion: closed at the Round 5 hard cap, below the 90%-on-all-four
gate, on every one of the four file types** — Word 50%, Excel 52%,
PowerPoint 59.1%, PDF ≈30.8%, none within reach of 90% and all four would
need to clear it simultaneously for the gate to trigger Kathy. This is the
same structural shape the earlier Phase 1-4 Kathy fidelity cycle concluded
in (below its own gate, reported to the user rather than extended past its
cap) — not a surprise outcome, and flagged as the likely ending as early as
Round 3's own report. Kathy never ran in this loop at all, across all 5
rounds, because the gate to invoke her (all four ≥90%) was never met even
once.

### 8.8 Gate status (Round 6 — current; loop continues under the cap raised
### 5→10 on 2026-12-12)

**Word 60% (up from 50%, 12/20), Excel 52% (unchanged, 13/25), PowerPoint
59.1% (unchanged, 13/22), PDF ≈38.5% (up from ≈30.8%, 5/13).** Round 6 was
PDF + Word per the coordinator's own instruction (PDF furthest below gate,
Word longest-stalled) — Bob did not touch Excel or PowerPoint this round,
confirmed by the full e2e suite passing with zero regressions in any
Excel/PowerPoint spec. All four numbers independently verified by Gwen this
round, not taken on Bob's own count. All four remain below the loop's 90%
gate — **Kathy does not run this round**; this measurement goes straight
back to Bob, per the loop rule.

**Starting-state wrinkle, independently confirmed:** the working tree
already contained substantial real, uncommitted Round-6-tagged code (the PDF
outline panel, Word lists, Word comments) with no prior `TEST_RESULTS.md`
entry when this round began — confirmed via `git status` that `src/`/
`tests/`/`docs/` are still genuinely untracked in this repo. Bob treated it
as this round's own starting point rather than discarding or duplicating it;
Gwen independently verified the code is real (not a stub) and backs the
checklist items it claims, same bar as every other round's "Implemented"
entries.

**What changed and how Gwen independently confirmed it, this round:**
- **PDF item 12** (outline/bookmarks panel): re-read `pdf-outline.ts`
  (PDFium native bookmark-walk) and `PdfViewer.tsx`'s outline sidebar + the
  `onScroll` midpoint-threshold fix directly against the claim — matches, no
  stub. Ran `tests/unit/file-service-pdf-outline.spec.ts` directly (5/5
  pass). Rebuilt the packaged app fresh (`rm -rf .vite out && npm run
  package`) and ran `tests/e2e/editor-pdf-outline.spec.ts` directly (2/2
  pass).
- **Word items 12/15** (bulleted/numbered lists, comments): re-read
  `toggleList()`/`normalizeListNesting()`/`CommentsPanel`/
  `handleAddComment()` in `EditorScreen.tsx` and `docxCommentDtos()`/
  `commentRangeXml()`/`resolveListNumbering()` in `FileService` directly
  against the claim — matches, no stub. Ran
  `tests/unit/file-service-direct-edit-word-lists-comments.spec.ts` directly
  (4/4 pass). Ran `tests/e2e/editor-word-lists-comments.spec.ts` directly
  against the same fresh package rebuild (2/2 pass).
- **Both bug-fix claims re-checked directly in source, not just taken on
  Bob's word:** the PDF scroll-midpoint threshold
  (`container.scrollTop + container.clientHeight / 2` replacing the old
  `scrollTop + 10`) and the list-DOM-unwrap (`normalizeListNesting()`
  unwrapping a `<p>` whose only content is a nested `<ul>`/`<ol>` after
  `execCommand`) are both genuinely present in the code and match the
  mechanism Bob described — confirmed by direct line-level read of
  `PdfViewer.tsx`'s `onScroll` handler and `EditorScreen.tsx`'s
  `normalizeListNesting()`/`toggleList()`, not just re-running the tests that
  exercise them.
- **Excel/PowerPoint unchanged, independently re-confirmed via the full
  suite, not just assumed from Bob's claim of "didn't touch them"**: full
  `npx playwright test` run (all 92 specs, not just the PDF/Word-specific
  ones) → **92 passed, 0 failed, out of 92** — includes
  `editor-excel-cell-interaction.spec.ts`, `editor-excel-formula-bar-range.spec.ts`
  (Excel), `editor-pptx-text-interaction.spec.ts`,
  `editor-pptx-multi-element-format.spec.ts` (PowerPoint), all passing
  unchanged.
- **No leftover scratch artifacts**: confirmed via directory listing that no
  `tests/e2e/*scratch*` file remains (Bob's two disposable debug specs were
  genuinely deleted), and via a repo-wide search that no stray genoffice
  clone exists anywhere inside the repo tree (only the already-vendored,
  `.git`-free `src/main/vendor/genoffice/` and the unrelated
  `file-service-genoffice-engines.spec.ts`/`copy-vendor-genoffice-assets.mjs`
  file names matched).
- **Full suite re-run, independently, before and after the above**: `npm run
  typecheck` clean (exit 0, all 4 projects including
  `build:vendor-genoffice`), `npm run lint` clean (0 errors/warnings), `npx
  vitest run` → **200 passed, 3 failed, out of 203** (identical to Bob's own
  reported number, same 3 pre-existing `propose-edit-ops-shape-bug.spec.ts`
  failures — Peter's bug, confirmed still untouched and unchanged), fresh
  `npm run package` succeeded, `npx playwright test` (full e2e suite, every
  spec) → **92 passed, 0 failed, out of 92** (90 pre-existing + the 2 new in
  `editor-word-lists-comments.spec.ts`).

| File type | R1 | R2 | R3 | R4 | R5 | R6 (current) | Net Δ this round |
|---|---|---|---|---|---|---|---|
| Word | 50% (10/20) | 50% (10/20) | 50% (10/20) | 50% (10/20) | 50% (10/20) | **60% (12/20)** | +2 items (+10 pts) |
| Excel | 44%→40%* (11/25→10/25) | 40% (10/25) | 52% (13/25) | 52% (13/25) | 52% (13/25) | **52% (13/25)** | 0 (not this round's scope) |
| PowerPoint | ≈45.5% (10/22) | ≈45.5% (10/22) | ≈45.5% (10/22) | 59.1% (13/22) | 59.1% (13/22) | **59.1% (13/22)** | 0 (not this round's scope) |
| PDF | 0% (0/13) | ≈23.1% (3/13) | ≈23.1% (3/13) | ≈23.1% (3/13) | ≈30.8% (4/13) | **≈38.5% (5/13)** | +1 item (+7.7 pts) |

*Excel's Round 1→2 figure is a correction, not a regression — see §8.7's own
note.

**Gate check: none of the four reaches 90% — Word 60%, Excel 52%, PowerPoint
59.1%, PDF ≈38.5%. Per the loop rule, this report goes straight back to Bob
for Round 7, not to Kathy.**

**Recommended Round 7 priority (Gwen's own, Bob may override per his own
judgment same as every prior round):**
1. **PDF remains furthest below gate by a wide margin (≈38.5% vs. Word's
   60%)** — the biggest remaining PDF capabilities are annotations (item 4)
   and in-place text editing (item 9), both large genoffice subsystems in
   their own right. Per Bob's own structural note this round, real
   annotation *persistence* needs either a new PDF-writing engine component
   (`pdf2docx` is read/extract/convert-only today, no incremental-update
   writer) or a disclosed, scoped-down in-memory-only overlay as an interim
   step — a scope decision Round 7 should make explicitly before starting,
   not discover mid-round. A single scoped-down annotation type (e.g.
   highlight only) is the more tractable next PDF capability of the two per
   Bob's own assessment; Gwen has no independent basis to override that
   judgment this round.
2. **Word's remaining items are smaller and more self-contained** (full
   justify — item 11, paragraph style presets — item 13, strikethrough —
   item 20) than PDF's two large remaining items, and Word has just shown its
   first movement in 5 rounds — worth a lighter continued push if Round 7's
   budget allows after PDF, same "don't abandon a type that just started
   moving" reasoning Round 4→5 applied to PDF itself.
3. **Excel and PowerPoint remain the two strongest performers (52%, 59.1%)
   and should stay lowest priority** unless Round 7 finishes an early
   PDF/Word push with genuine spare capacity — unchanged reasoning from every
   prior round's own recommendation.
4. **Reaching 90% on all four, or even on PDF alone, remains structurally
   out of reach within a small number of further rounds** — PDF would still
   need 7 more of its remaining 8 items; the honest goal for Round 7 is
   continuing to move real numbers, same as every round since Round 3's own
   assessment, not expecting the gate to trigger.
