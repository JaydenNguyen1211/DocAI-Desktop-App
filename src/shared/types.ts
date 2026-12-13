/**
 * Cross-process types shared between main, preload and renderer. Keeping
 * these in `src/shared` (rather than duplicating per-process) is what makes
 * `window.mazentas`'s typed surface and the main-process IPC handlers agree
 * with each other at compile time.
 */

/** Every IPC handler replies with this envelope instead of throwing across
 * the context bridge, so the renderer always has a code to branch on. */
export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };

export interface AppInfo {
  name: string;
  version: string;
}

/**
 * Minimum Gateway error codes, lifted verbatim from docs/SPEC.md §7 so later
 * phases (auth, agent runtime, wallet) don't each redefine this union
 * slightly differently.
 */
export type GatewayErrorCode =
  | 'provider_down'
  | 'wallet_empty'
  | 'limit_reached'
  | 'session_expired'
  | 'rate_limited';

/**
 * Phase 2 — Tài khoản (E1, E12). The renderer only ever sees this shape —
 * never a raw session token, which stays main-process-side behind
 * `safeStorage` per docs/SPEC.md §10 ("Token phiên lưu bằng safeStorage.
 * App không giữ khoá API của hãng nào").
 */
export interface AuthSession {
  email: string;
  displayName: string;
}

/**
 * Auth-flow error codes the mock/real Gateway's `/auth` routes reply with.
 * Each maps to one of design frames 1.4/1.5/1.6's exact Vietnamese copy in
 * `src/renderer/locales/vi.json`'s `auth.*` namespace — the renderer maps
 * `code` to copy, it never hardcodes English-keyed strings.
 */
export type AuthErrorCode =
  | 'invalid_credentials'
  | 'account_locked'
  | 'email_taken'
  | 'invalid_code'
  | 'wrong_old_password'
  | 'not_logged_in'
  | 'weak_password';

export interface AuthError {
  code: AuthErrorCode;
  message: string;
  /** Only set for `invalid_credentials` — design frame 1.4: "Còn N lần thử
   * trước khi tạm khoá 15 phút." */
  remainingAttempts?: number;
}

/**
 * Phase 2 — Cài đặt (E12 12.1). Keys match `setting` table rows per
 * docs/SPEC.md §5; `language`/`defaultFolder`/privacy toggles are the only
 * ones E12 actually exposes — no plan/quota keys (the design's own note at
 * the bottom of E12: "Không có gói hay hạn mức ở đây").
 */
export interface SettingsSnapshot {
  language: string;
  defaultFolder: string | null;
  saveChatHistory: boolean;
  sendAnonymousReports: boolean;
}

export type SettingKey = keyof SettingsSnapshot;

/**
 * Phase 3 — Chat và đội (SPEC.md §12 row 3, §5's `staff`/`channel`/`message`
 * tables, design artifact frames Đội S1–S3/S6, Kho K1–K3). Kept in
 * `src/shared/types.ts` (not duplicated per-service) so main-process
 * services, IPC handlers and the renderer agree on these shapes at compile
 * time, same convention Phase 2 established for `AuthSession`/`AuthError`.
 */

/** §5 `staff.provider` — abbreviations only, never a logo, per SPEC.md §2
 * ("Hãng AI chỉ hiện bằng chữ viết tắt... không dùng logo"). */
export type Provider = 'CL' | 'OA' | 'DS' | 'GL' | 'GK';

export type StaffStatus = 'active' | 'paused' | 'stopped';

/** One row of `staff` (§5), shaped for the renderer — never the raw DB row,
 * same "service returns a shaped DTO, not the Drizzle row" convention
 * `AuthSession` already set for Phase 2. */
export interface StaffSummary {
  id: string;
  displayName: string;
  role: string;
  isDeputy: boolean;
  provider: Provider;
  tier: string;
  teacherName: string | null;
  monthlyLimitMicro: number | null;
  khoPackageId: string | null;
  status: StaffStatus;
}

/** Design frame S3 — "Hồ sơ gộp một chỗ": trường, lương, thầy chuyên môn,
 * quyền, sổ tay, all in one profile panel inside the staff's DM (no separate
 * Ví/Sổ tay pages — see docs/IMPLEMENTATION_PLAN.md Phase 3 reuse notes).
 * `usageThisMonthMicro`/`notebook` are real columns Phase 3 can already read
 * (`usage`, `notebook` tables exist since Phase 1's schema); they will
 * usually be empty/zero until Phase 4's AgentRuntime starts writing to them
 * — that is a data-population gap for a later phase, not a shape gap here.
 */
export interface NotebookEntryDto {
  id: string;
  text: string;
  createdAt: number;
}

export interface StaffProfile {
  staff: StaffSummary;
  usageThisMonthMicro: number;
  notebook: NotebookEntryDto[];
}

export type ChannelKind = 'team' | 'dm';

/** One row of `channel` (§5), shaped with the display fields the sidebar
 * needs (title/subtitle/unread) pre-computed server-side rather than making
 * the renderer re-derive them from raw messages. */
export interface ChannelSummary {
  id: string;
  kind: ChannelKind;
  staffId: string | null;
  title: string;
  subtitle: string | null;
  /** Always 0 in Phase 3 — there is no "mark as read" concept yet (no
   * AgentRuntime pushing unprompted messages to count as unread against).
   * Reserved so the sidebar's badge UI doesn't need a later reshape. */
  unreadCount: number;
}

export type MessageAuthor = 'boss' | 'system' | string; // string = a staff id

/** §5 `message.kind` — Phase 3 only ever writes/reads `text` and
 * `system_notice` for real; `task_card`/`review_card`/`choice` are typed
 * placeholders Phase 4/5 fill in (AgentRuntime task cards, ReviewCard,
 * Mazen's "chọn nhân viên trong Kho" suggestion card — EC-09/EC-11 below is
 * the one Phase-3 case that already needs a `choice`-shaped body, so its
 * payload is spelled out now rather than left as `unknown`). */
export type MessageKind = 'text' | 'task_card' | 'review_card' | 'system_notice' | 'choice';

export interface TextMessageBody {
  text: string;
  /** Staff ids resolved from `@Name` tokens in `text`, per EC-09/EC-11's
   * "chỉ hiện người trong đội" rule (SPEC.md §7) — the renderer highlights
   * these tokens without re-parsing `text` itself. */
  mentionedStaffIds?: string[];
}

export interface SystemNoticeMessageBody {
  text: string;
}

/**
 * EC-09/EC-11 — "`@` người ngoài đội, không ai phù hợp": Mazen suggests Kho
 * packages instead of silently no-opping. **Unchanged** from Phase 3 (not
 * turned into a union member of something broader) specifically because
 * `tests/unit/chat-service.spec.ts`/`tests/unit/ipc-contract-phase3.spec.ts`
 * (both left untouched by this phase, per the "never edit an existing spec
 * file" rule) cast a value `as ChoiceMessageBody` and read `.khoSuggestions`
 * straight off it with no narrowing — if this type became a union with a
 * sibling that lacks that field, that property access would stop
 * type-checking for both files (confirmed by trying exactly that during this
 * phase's own build and reverting). `choiceKind` is still a new, additive,
 * optional field on this same shape so a renderer type guard can
 * distinguish it from the new wallet-insufficient body below without an
 * `in` check alone ever being ambiguous between the two.
 */
export interface ChoiceMessageBody {
  choiceKind?: 'kho_suggestion';
  text: string;
  khoSuggestions: KhoPackageSummary[];
}

/**
 * Phase 4 — §7 point 3 / §8 / EC-05 / TC-UNIT-021: Mazen's pre-assignment
 * wallet check. A deliberately **separate** type from `ChoiceMessageBody`
 * (see that type's own doc comment for why it isn't a union member of it) —
 * both are still "the boss is asked to pick one of two things" cards in the
 * design (14.6), just not the same TypeScript shape.
 */
export interface WalletInsufficientChoiceBody {
  choiceKind: 'wallet_insufficient';
  text: string;
  estimatedCostMicro: number;
  balanceMicro: number;
}

/**
 * E14 edge-case coverage, gated UI-fidelity cycle Round 3 — EC-12 ("Hãng của
 * nhân viên lỗi"). `staff.ts`'s `runStaffTask()` already detects a
 * `provider_down` Gateway error and has the staff self-report the stop in
 * chat (SPEC.md §9's "Nhân viên: tự báo trong chat là đã dừng hoạt động");
 * this type is the other half spec names in the same bullet — "App hỏi sếp:
 * đợi hãng chạy lại hay tạm làm bằng hãng khác... Không bao giờ tự đổi" —
 * the app (not the staff, not Mazen) asks, so `author: 'system'` same as
 * `kho-service.ts`'s own install-announcement `system_notice`.
 * `hasBackupProvider` is `true` only when `staff.backup_providers` actually
 * has an entry (today: only Mazen's seed row) — the renderer only offers
 * "Tạm đổi hãng khác" when there is a real backup to switch to, never a
 * fake widening of data that doesn't exist for ordinary Kho-installed staff.
 */
export interface ProviderDownChoiceBody {
  choiceKind: 'provider_down';
  text: string;
  staffId: string;
  provider: Provider;
  hasBackupProvider: boolean;
}

/**
 * Phase 4 — Agent (SPEC.md §12 row 4, §3's task flow, §5 `task`/`task_input`
 * tables). Mirrors the `task.status` column verbatim.
 */
export type TaskStatus = 'queued' | 'running' | 'waiting_file' | 'stopped' | 'done' | 'needs_review' | 'approved' | 'rejected';

/** One `task` row (§5), shaped for the renderer/IPC layer — never the raw
 * Drizzle row, same convention `StaffSummary`/`AuthSession` already set. */
export interface TaskSummary {
  id: string;
  parentTaskId: string | null;
  assigneeStaffId: string | null;
  status: TaskStatus;
  costMicro: number;
  createdAt: number;
  /** Latest human-readable result line (e.g. "1 hoá đơn cần xem"), parsed
   * out of `task.checkpoint_json`'s `note` field by `TaskService` — reused
   * as a general "latest status text" slot rather than adding a schema
   * column, since `checkpoint_json` already exists for EC-33's resume
   * state and nothing about this phase's usage conflicts with that. `null`
   * until the task has produced at least one result line. */
  note: string | null;
}

/** One row of design frame E7's result table / the chat's `review_card`
 * message — a point-in-time snapshot taken when the card is first posted.
 * `status` here is only the snapshot; the renderer re-fetches each
 * `taskId`'s *live* status via `window.mazentas.task.get` before trusting
 * "Chờ duyệt" vs. "Đã duyệt", since `message.bodyJson` rows are immutable
 * once inserted (same append-only convention every other message kind
 * already follows) while the underlying `task` row's status keeps changing
 * after Duyệt/Yêu cầu sửa. */
export interface ReviewTaskEntry {
  taskId: string;
  title: string;
  assigneeStaffId: string;
  status: TaskStatus;
  resultNote: string;
  costMicro: number;
  fileId: string | null;
  fileName: string | null;
}

/** Design frame E7 — "Xong N việc, M việc chờ sếp duyệt" card. Rendered as
 * one row per `tasks` entry, with Duyệt/Yêu cầu sửa buttons only on the
 * entries whose *live* status is `needs_review` (SPEC.md §6's own caption:
 * "Hai nút duy nhất trên kết quả"). */
export interface ReviewCardMessageBody {
  text: string;
  tasks: ReviewTaskEntry[];
}

export type MessageBody =
  | TextMessageBody
  | SystemNoticeMessageBody
  | ChoiceMessageBody
  | WalletInsufficientChoiceBody
  | ProviderDownChoiceBody
  | ReviewCardMessageBody
  | Record<string, unknown>;

export interface ChatMessage {
  id: string;
  channelId: string;
  author: MessageAuthor;
  kind: MessageKind;
  body: MessageBody;
  createdAt: number;
}

/** Result of `ChatService.send()` — the boss's own persisted message plus
 * whatever stub reply(ies) Phase 3 synthesized (see `chat-service.ts`'s own
 * doc comment on why these are canned acknowledgements, not real AgentRuntime
 * output — that is Phase 4's job). */
export interface SendMessageResult {
  message: ChatMessage;
  replies: ChatMessage[];
}

/** Kho K1–K3 — one catalog entry, read from the (mock) Gateway's `/kho`
 * routes. `alreadyInstalledStaffId` is computed by cross-referencing the
 * local `staff` table against `khoPackageId`, so the renderer can show the
 * design's "Đã trong đội · Mở chat" chip (EC-17) without a second round
 * trip. */
/** Round 16 of the gated UI-fidelity cycle: K2's "Hằng biết gì?" card is a
 * 3-bullet narrative knowledge disclosure, not a one-line description —
 * each bullet has a bold lead-in (`title`) and a sentence (`text`), with an
 * icon whose color the design ties to a specific disclosure kind (indigo
 * for taught documents, amber for fine-tune training, green for the
 * pre-listing exam). Confirmed verbatim against the design's K2 frame
 * (`Mazentas - Kho nhân viên.dc.html`) — the design's own 3 `<svg>` icons
 * are simplified to a plain glyph per icon kind, the same "initials tile
 * over illustrated face" simplification `Avatar.tsx`'s own doc comment
 * already establishes for this app, not a new fidelity trade-off. */
export interface KhoKnowledgeBullet {
  icon: 'doc' | 'spark' | 'check';
  title: string;
  text: string;
}

/** Round 16: K2's full "Đánh giá" reviews card — one row per real review
 * (reviewer name/role, that reviewer's own 1–5 star rating, a relative
 * timestamp, and their comment), below the card's own aggregate header
 * (which reuses the package's existing `rating`/`reviewCount` fields rather
 * than duplicating them here). */
export interface KhoReview {
  reviewerName: string;
  reviewerRole: string;
  stars: number;
  relativeTime: string;
  comment: string;
}

/** Round 16: K2's aside "Nhân viên cùng nhà phát triển" list — confirmed in
 * the design as a plain (non-interactive) list of other staff, not a link
 * to another catalog entry: one of the two design rows (`Quang · Quyết toán
 * TNCN`, rating 4,7) happens to share its display name/role/rating with
 * `mock-kho-routes.ts`'s own `quyet-toan-tncn` catalog entry, but that
 * entry's `teacherName` ("Số Thuế Lab") does not match Hằng's own
 * (`Studio Sổ Sách`) — confirming this design frame's own "cùng nhà phát
 * triển" claim isn't backed by a real teacherName match in today's data
 * model, so this stays static illustrative content (per the design's own
 * disclosure note), not a cross-navigation link. */
export interface KhoRelatedStaffEntry {
  displayName: string;
  role: string;
  rating: number;
  avatarColor: string;
}

export interface KhoPackageSummary {
  id: string;
  displayName: string;
  role: string;
  provider: Provider;
  tier: string;
  teacherName: string;
  teacherVerified: boolean;
  hasDocs: boolean;
  hasFineTune: boolean;
  priceMicro: number;
  rating: number;
  /** Round 15 of the gated UI-fidelity cycle: K2's "Đánh giá" stat card
   * shows the rating together with a review count ("★ 4,8 · 412", design's
   * own `Mazentas - Kho nhân viên.dc.html` K2 frame) — not the bare rating
   * alone. */
  reviewCount: number;
  installs: number;
  /** Round 15: K2's 3rd stat card, "Cập nhật" — the design's own example
   * ("28/11/2026" for Hằng) is a fixed display string, not an ISO date to
   * reformat, so this field is stored display-ready (same convention
   * `teacherName`/`description` already use for Vietnamese catalog copy). */
  updatedAt: string;
  /** Round 15: K2's 4th stat card, "Điểm kiểm tra" — out of 100, the design's
   * own "92/100" for Hằng ties directly to its "Kiểm tra trước khi lên kho:
   * làm đúng 92/100 bài thi nghiệp vụ" copy elsewhere on the same frame. */
  testScore: number;
  description: string;
  /** Round 16 — optional, and genuinely absent (not empty-array) for every
   * catalog entry except Hằng: the design's K2 frame only has a worked
   * example for one package, so these 3 fields are never fabricated for
   * the other 4 (`KhoDetailScreen.tsx` falls back to the plain
   * `description`/tag-pair rendering above when they're absent). When
   * `knowledgeBullets` is present, the aside's "Đổi trường được không?"
   * section (derived from this same package's own `provider`/`tier`, no
   * extra field needed) renders alongside it — both only ever shown
   * together on the one frame that has either. */
  knowledgeBullets?: KhoKnowledgeBullet[];
  reviews?: KhoReview[];
  sameDeveloperStaff?: KhoRelatedStaffEntry[];
  alreadyInstalledStaffId: string | null;
}

export interface KhoInstallResult {
  staff: StaffSummary;
  /** True when the package's `khoPackageId` already matched an installed
   * staff row — EC-17: the install is a no-op short-circuit, not a second
   * `staff` row. */
  alreadyInstalled: boolean;
}

/**
 * Phase 5 (restarted) — File và trình soạn (SPEC.md §12 row 5, §5
 * `file`/`file_version`/`change_set`/`folder`/`task_input` tables, design
 * frames E10/Editors). Restarted from scratch on a full-integration mandate:
 * real byte-level engines (`src/main/vendor/genoffice/`'s vendored
 * `docx-engine`/`pptx-engine`/`xlsx-gateway`/`pdf2docx`/`zip-gate`), not the
 * discarded Round 1-2 bookkeeping-only approach. See
 * `docs/IMPLEMENTATION_PLAN.md`'s Phase 5 section for which engine covers
 * which `FileKind`, and what's genuinely byte-real vs. still read-only/
 * deferred this round.
 *
 * `FileKind` drives the `.ft`/`data-doctype` accent tokens `tokens.css`
 * already reserved in Phase 1 (`--accent-word`/`-excel`/`-ppt`/`-pdf`).
 */
export type FileKind = 'word' | 'excel' | 'ppt' | 'pdf' | 'image' | 'other';

/** One node of the real, fs-backed working-folder tree (design frame E10,
 * `FolderTree`). A `file` node's `id` is the `file` table row id (registered
 * on first scan — see `FolderService.list()`'s own doc comment); a `folder`
 * node's `id` is the `folder` table row id. */
export type FolderNode =
  | { type: 'folder'; id: string; name: string; relativePath: string; children: FolderNode[] }
  | { type: 'file'; id: string; name: string; relativePath: string; fileKind: FileKind };

/**
 * Real per-format content, one variant per engine actually wired this round:
 * - `paragraphs` — `.docx` (real `docx-engine` `parseDocx`) and `.txt`/`.md`
 *   (plain `node:fs` read split on newlines). Backs the real direct-edit
 *   surface (`EditorScreen`'s `isEditableSurface`) — see `FileService`'s own
 *   doc comment.
 * - `pdf` — Phase 5 (restarted) Round 6: real `pdf2docx` `convertPdfToDocx`
 *   (PDFium char-level extraction → layout analysis → OOXML rebuild) piped
 *   straight into the same `docx-engine` paragraph reader `paragraphs`
 *   itself uses, so a `.pdf`'s real text genuinely renders instead of the
 *   old generic "chưa xem trước được" fallback. Kept as its own kind
 *   (never merged into `paragraphs`) **on purpose**: `paragraphs` is also
 *   the signal `EditorScreen` uses to turn on the boss's own direct-edit
 *   `contentEditable` surface (`isEditableSurface`) and route Ctrl+S at
 *   `FileService.saveDirectEdit()`, which only ever writes a real `.docx` —
 *   a `.pdf` has no such write-back this round (read-only, same disclosed
 *   boundary `slides` below already has for `.pptx` reads), so it must not
 *   share the kind that flips that surface on. `pageCount` (Bob→Gwen→Kathy
 *   loop Round 2) is the real PDFium page count (`convertPdfToDocx`'s own
 *   `ConvertResult.pages`, already computed for the text-extraction path —
 *   no second PDFium pass needed just to count pages) backing the new real
 *   page-by-page raster viewer (`PdfViewer.tsx`): genoffice's own real
 *   `apps/pdf` renders every page via `pdf.js`'s canvas (see that app's
 *   `PdfPage.tsx`); this app instead rasterizes each page through the
 *   already-vendored `pdf2docx` PDFium engine's own `extract.renderPageByIndexPng`
 *   (`FileService.renderPdfPage()`) — real PDFium page pixels, not a second
 *   PDF-rendering library (`pdfjs-dist`) added just to match genoffice's own
 *   specific backend choice. A disclosed "adapt, don't transplant" call:
 *   the *visual fidelity and interaction shape* (continuous page scroll,
 *   lazy-rendered thumbnail rail, zoom) is ported from `apps/pdf/src`; the
 *   *rendering backend* is genoffice's own other already-vendored real
 *   engine instead of a second one this app has no other use for.
 * - `grid` — `.xlsx` (real `xlsx-gateway` `readSheetRows`). `formulas`
 *   (Bob→Gwen→Kathy loop Round 3) is a sparse same-shape overlay built from
 *   `readBasicWorkbook`'s own `CellState.formula` (the editable model that
 *   "keeps a formula as a formula" per that function's own doc comment,
 *   unlike `readSheetRows`'s cached-value-only read) — `rows[r][c]` always
 *   stays the cell's real computed display value (what the static grid
 *   paints), `formulas[r][c]` is the real formula text (`"=SUM(A1:A2)"`,
 *   leading `=` included, exactly as `CellState.formula` stores it) only
 *   where the cell genuinely is a formula, `null`/absent otherwise — this
 *   is what `ExcelGrid`'s formula bar shows/edits instead of the cached
 *   value, matching real Excel's own "the formula bar always shows the
 *   formula, the cell always shows the value" split.
 * - `slides` — `.pptx` (real `pptx-engine` `openPptx` read); accept
 *   (`FileService.acceptChangeSet()`) now has a real `savePptx` write path
 *   too (Round 6) via the `setSlideText` `ChangeOp`, direct boss editing of
 *   `.pptx` is still out of scope.
 * - `unsupported` — images and anything else with no real reader wired.
 */
export type FileContent =
  | { kind: 'paragraphs'; paragraphs: string[] }
  | { kind: 'pdf'; paragraphs: string[]; pageCount: number }
  | { kind: 'grid'; sheetName: string; rows: string[][]; formulas?: (string | null)[][] }
  | { kind: 'slides'; slideTexts: string[]; slidesLayout: SlideLayout[] }
  | { kind: 'unsupported'; reason: string };

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 1 — the minimal per-
 * element render projection genoffice `pptx-engine`'s own real `Slide`/
 * `SlideElement` model (`src/main/vendor/genoffice/pptx-engine/src/types.ts`)
 * needs for a real visual slide canvas, instead of `slideTexts`' flattened
 * one-string-per-slide summary. Deliberately a *narrow* projection — only
 * top-level elements (never walking into a `group`/`table` child, same
 * disclosed scope boundary `FileService.applySlideTextEdit()` already
 * uses for the AI write path), coordinates kept in EMU (genoffice's own
 * native unit) so the renderer does the DPI/px scaling, not this layer.
 * `editable` marks every element `FileService.saveDirectEditSlideText()`'s
 * `elementIndex` param can actually write back to (Round 4 — every top-level
 * text/shape element on the slide carrying real text, not just the first;
 * see `slideLayoutOf()`'s own doc comment for why genoffice's own real
 * per-element addressing, not a single-element simplification, is the
 * correct read now). `id` (`${topLevelElementIndex}`) is this app's own
 * equivalent of genoffice's own `sourceId` addressing — the same index
 * `applySlideTextEdit()` accepts as `elementIndex`, so what the boss sees as
 * "double-click to edit" on *any* editable element is never a lie about
 * which element save-back will touch.
 */
export interface SlideElementView {
  id: string;
  kind: 'text' | 'picture' | 'shape' | 'other';
  xEmu: number;
  yEmu: number;
  cxEmu: number;
  cyEmu: number;
  text: string;
  bold?: boolean;
  italic?: boolean;
  fontSizePt?: number;
  /** Round 4 — the element's own first-run real font family (genoffice
   * `pptx-engine`'s `TextRun.fontFamily`), shown/edited by the edit
   * overlay's own font-family control (checklist item 21). */
  fontFamily?: string;
  align?: ParagraphAlign;
  editable: boolean;
}

export interface SlideLayout {
  sizeEmu: { cx: number; cy: number };
  elements: SlideElementView[];
}

/** Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 2 — one real PDFium-
 * rasterized PDF page, returned by `file:renderPdfPage`
 * (`FileService.renderPdfPage()`). `dataUrl` is a real `data:image/png;base64,…`
 * encoding of the real PDFium bitmap (`extract.renderPageByIndexPng`'s own
 * `PageRender.data`) — genuine page pixels, not a placeholder box. */
export interface PdfPageRender {
  dataUrl: string;
  pixelWidth: number;
  pixelHeight: number;
}

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 5 — one real text-
 * search hit, returned by `file:searchPdfText` (`FileService.searchPdfText()`).
 * Ported from genoffice's own real `apps/pdf/src/renderer/search.ts`
 * `SearchMatch` shape (`{ pageIndex, rects: [x1,y1,x2,y2][] }`, PDF-space
 * rects grouped per text line so a match spanning a line wrap still paints
 * as multiple boxes rather than one box covering the gap between them) —
 * this app's own equivalent is backed by `pdf2docx`'s own real PDFium
 * char-level extraction (`extract.extractPage`'s `PdfChar[]`, already used
 * elsewhere in this engine, not a second text-extraction pass) instead of
 * `pdf.js`'s `getTextContent()`, same disclosed "adapt, don't transplant"
 * call `PdfViewer.tsx`'s own doc comment already makes for page rendering.
 * `rects` are fractions (0–1) of the page's own width/height in top-left-
 * origin/y-down CSS space (not PDF's bottom-left/y-up points) — the main
 * process already knows each page's real point size when it builds these,
 * so the renderer can position a highlight box as a plain CSS percentage
 * over the rendered page `<img>` at any zoom level, with no further unit
 * conversion needed on that side.
 */
export interface PdfSearchMatch {
  pageIndex: number;
  rects: { xFrac0: number; yFrac0: number; xFrac1: number; yFrac1: number }[];
}

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — one node of the
 * real PDF outline/bookmark tree, returned by `file:getPdfOutline`
 * (`FileService.getPdfOutline()`). Read directly off the real PDFium
 * bookmark API (`FPDFBookmark_GetFirstChild`/`GetNextSibling`/`GetTitle`/
 * `GetDest`/`GetAction` + `FPDFAction_GetDest`/`FPDFDest_GetDestPageIndex`),
 * the same native capability genoffice's own `apps/pdf/src/renderer/
 * OutlinePanel.tsx`/`heading-outline.ts` expose through `pdf.js`'s
 * `getOutline()` — this app substitutes PDFium's own bookmark walk for
 * `pdf.js`'s, same "adapt, don't transplant" call already disclosed for
 * page rendering/search. `pageIndex` is `null` when a bookmark's own
 * destination can't be resolved to a page (a malformed/unusual PDF) —
 * still shown in the panel (the title is real), just not clickable.
 */
export interface PdfOutlineEntry {
  title: string;
  pageIndex: number | null;
  children: PdfOutlineEntry[];
}

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 7 — one real character
 * of a page's own text, returned by `file:getPdfTextLayer`
 * (`FileService.getPdfTextLayer()`), backing a real selectable text layer
 * over the page's PNG raster so the boss's own mouse drag can select real
 * text (`window.getSelection()`), the prerequisite genoffice's own real
 * `apps/pdf/src/renderer/annotations.ts` `selectionQuadsByPage()` depends on
 * (it reads the live DOM selection, which needs real selectable text to
 * exist first). Same `pdf2docx` char-level extraction
 * (`extract.extractPage`'s `PdfChar[]`) `searchPdfText()` already uses, one
 * entry per real PDFium-extracted character — deliberately simpler than
 * genoffice's own per-text-item grouping (`pdf.js`'s own text items, each
 * possibly several characters) for robustness (no font-metrics-dependent
 * run-width math needed to keep a multi-char span visually aligned with the
 * raster underneath it); real mouse-drag text selection across many
 * single-char spans works the same way in a real browser regardless.
 * `xFrac0`/`yFrac0`/`xFrac1`/`yFrac1` are the same top-left-origin, y-down,
 * fraction-of-page-size unit `PdfSearchMatch`'s own rects already use.
 */
export interface PdfTextLayerChar {
  text: string;
  xFrac0: number;
  yFrac0: number;
  xFrac1: number;
  yFrac1: number;
}

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — the boss's own
 * direct-edit list-formatting state for one Word paragraph (`docx-engine`'s
 * own `Block.list?.kind`, `list-markers.ts`'s real bullet/numbering glyph
 * computation): `null` = a plain paragraph, `'bullet'`/`'number'` = a real
 * `<w:numPr>`-carrying list item. Paragraph-scoped (not run-scoped), same
 * reasoning `ParagraphAlign`'s own doc comment gives for why this is a
 * separate parallel array rather than folded into `FormattedRun`.
 */
export type ParagraphListType = 'bullet' | 'number';

/**
 * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — one real Word
 * comment (`docx-engine`'s own `word/comments.xml` model, `CommentInfo`),
 * projected down to what `EditorScreen`'s comments panel needs:
 * `paragraphIndex` is this app's own simplified "comment scope = one whole
 * editable paragraph" addressing (see `FileService`'s own doc comment on
 * `docxEditableSlots`/`buildDirectEditSaveBlocks` for why — the direct-edit
 * save path already regenerates every paragraph from scratch and has no
 * finer-grained run-identity to anchor a sub-paragraph comment range
 * against), `null` when a comment's own range couldn't be matched back to
 * one of this document's editable paragraph slots (e.g. it was originally
 * anchored inside a table/image this round's direct-edit surface doesn't
 * touch) — still shown in the panel, just not tied to a specific paragraph.
 */
export interface WordCommentDto {
  id: string;
  author: string;
  date: string | null;
  text: string;
  paragraphIndex: number | null;
}

/**
 * Phase 5 (restarted) Round 4 — one run of text with the minimal slice of
 * genoffice `docx-engine`'s own real `Run` model (`bold`/`italic`/
 * `underline`) that the boss's own direct typing in `EditorScreen` can
 * produce and have genuinely persisted, round-tripped through real
 * `saveDocx` bytes — not a CSS-only visual trick. Kept as its own type
 * (never merged into `FileContent`'s `paragraphs` variant) so
 * `FileService.openFile()`'s existing `content).toEqual({ kind: 'paragraphs',
 * paragraphs: [...] })` assertions (`tests/unit/file-service-genoffice-engines.spec.ts`,
 * `tests/unit/folder-service-create-file-of-kind.spec.ts`) keep passing
 * unchanged — those assert the *display* shape, this is a separate *edit*
 * surface carried on `FileOpenResult` itself (see below).
 */
export interface FormattedRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /**
   * Phase 5 (restarted) Round 5 — Kathy's Round 2 rescore's item 2: the
   * design's own secondary "format group" toolbar (`Word/01/02/05/06.png`,
   * pixel-identical across every ribbon tab) shows font-family/size controls
   * as a near-constant, not just Bold/Italic/Underline. Mirrors genoffice
   * `docx-engine`'s own `Run.font`/`Run.sizeHalfPoints` fields exactly (see
   * `docx-engine/src/types.ts`) — real run-level formatting, genuinely
   * round-tripped through `<w:rFonts>`/`<w:sz>`, not a CSS-only overlay.
   */
  fontFamily?: string;
  fontSizeHalfPoints?: number;
}

/**
 * Phase 5 (restarted) Round 5 — the 3 alignment buttons the design's own
 * secondary toolbar always shows (left/center/right; the design never
 * exposes "justify"/"distribute" as a 4th button in any Editors frame).
 * Paragraph-level (OOXML `w:jc`), so this is carried as its own array
 * parallel to `editableParagraphs` (one entry per paragraph), not folded
 * into `FormattedRun` (which is run-, not paragraph-, scoped).
 */
export type ParagraphAlign = 'left' | 'center' | 'right';

/** §5 `change_set.ops_json`, parsed. `insert`/`delete` are paragraph-indexed
 * (Word/text/PDF-preview); `setCell` is the real xlsx op, applied via
 * `xlsx-gateway`'s own `applyCellEditsToXlsx`. */
export type ChangeOp =
  | { type: 'insert'; afterParagraph: number; text: string }
  | { type: 'delete'; paragraph: number }
  | { type: 'setCell'; sheetName: string; row: number; column: number; value: string }
  /**
   * Phase 5 (restarted) Round 6 — `.pptx`'s real write path. Granularity
   * matches the one already shown to the boss for a `.pptx`: `FileContent`'s
   * own `slides` variant is one full-text string per slide
   * (`slideTexts[slide]`, see `FileService.readContent`'s `slideText()`
   * helper), not a per-run/per-paragraph breakdown the way `.docx`'s
   * `insert`/`delete` ops are — so "replace slide N's text with this" is the
   * matching real-write unit, not a finer-grained op this round's read model
   * can't even address. See `FileService.applySlideTextEdit`'s own doc
   * comment for exactly what gets replaced on the real slide.
   */
  | { type: 'setSlideText'; slide: number; text: string };

export type ChangeSetStatus = 'pending' | 'accepted' | 'rejected';

export interface ChangeSetDto {
  id: string;
  taskId: string;
  fileId: string;
  status: ChangeSetStatus;
  /** Human-readable one-liner — today always the agent tool's own
   * `args.summary` (see `tools.ts`), shown in the editor next to the ops
   * themselves since a boss reading "chèn 1 đoạn" alone isn't enough context. */
  summary: string;
  ops: ChangeOp[];
  /**
   * Phase 5 (restarted) — Round 2: who proposed this change and when, for
   * the design's floating "Minh · vừa xong" review card (`Word/05.png`,
   * `06.png`) — the accept/reject UI the persistent `.mz-ed-changes`
   * side-panel list previously didn't reproduce at all. Populated only by
   * `FileService.openFile()`'s own `task`/`staff` join (the single
   * call-site that renders this) via a `LEFT JOIN`, so a deputy-run task
   * with no human-named assignee still returns a usable (if generic)
   * row rather than failing the join. `proposeChange()`/`acceptChangeSet()`/
   * `rejectChangeSet()`'s own narrower selects leave these `null` — no
   * caller of those three needs them, and doing the extra two-table join
   * there would be pure waste.
   */
  createdAt: number | null;
  staffName: string | null;
  staffProvider: string | null;
}

/** §5 `file_version`, shaped for the renderer — see `FileService`'s own doc
 * comment for why `pathSnapshot` points at a copy under the app's own
 * versions directory, never the live working file. */
export interface FileVersionDto {
  id: string;
  createdAt: number;
  author: string;
  approvedTaskId: string | null;
}

export interface FileOpenResult {
  file: { id: string; name: string; relativePath: string; fileKind: FileKind; folderId: string | null };
  content: FileContent;
  pendingChangeSets: ChangeSetDto[];
  versions: FileVersionDto[];
  /** EC-04 — hash/mtime mismatch against what `FileService` last recorded
   * (edited outside the app). Surfaced, never silently overwritten. */
  externallyModified: boolean;
  /**
   * Phase 5 (restarted) Round 4 — the real editable run sequence behind
   * `content`'s own `paragraphs` (when present): one entry per genuinely
   * editable text paragraph (`docx-engine` block type `paragraph`/`heading`/
   * `listItem`; a `table`/`image`/`passthrough` block is never one of these
   * slots, so `EditorScreen`'s direct-edit surface can never overwrite one),
   * each a `FormattedRun[]` carrying real bold/italic/underline. `null` for
   * every `FileContent` kind other than `paragraphs` (`grid`/`slides`/
   * `unsupported` have no direct-edit surface this round — see
   * `FileService`'s own class doc comment for the full per-kind scope
   * table). For `.txt`/`.md`, this is simply each paragraph's plain text as
   * its own single unformatted run — kept in lockstep with `content.paragraphs`
   * since plain text has no table/image blocks to diverge from. See
   * `FileService.saveDirectEdit()` for the save-back path this feeds.
   */
  editableParagraphs: FormattedRun[][] | null;
  /**
   * Phase 5 (restarted) Round 5 — one `ParagraphAlign` per entry of
   * `editableParagraphs` (same order/length), read from `docx-engine`'s own
   * parsed `Block.format?.align` (`'left'`/`'center'`/`'right'` map
   * directly; `'justify'`/`'distribute'`/absent default to `'left'`, the
   * design's own 3-button set never exposing a 4th state). `null` exactly
   * when `editableParagraphs` is `null` (no direct-edit surface this round).
   * A separate parallel array, not folded into `FormattedRun` — alignment is
   * paragraph-, not run-, scoped, same reasoning `ParagraphAlign`'s own doc
   * comment gives.
   */
  editableParagraphAlign: ParagraphAlign[] | null;
  /**
   * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — one
   * `ParagraphListType | null` per entry of `editableParagraphs` (same
   * order/length), read from `docx-engine`'s own parsed `Block.list?.kind`.
   * `null` exactly when `editableParagraphs` is `null`, same convention
   * `editableParagraphAlign` already follows.
   */
  editableParagraphList: (ParagraphListType | null)[] | null;
  /**
   * Bob→Gwen→Kathy loop (GenOffice direct-edit) Round 6 — real Word
   * comments (`word/comments.xml`, genoffice `docx-engine`'s own
   * `CommentInfo`), always `[]` for a non-`word` file or a `word` file with
   * none. See `WordCommentDto`'s own doc comment for the `paragraphIndex`
   * addressing this app uses.
   */
  comments: WordCommentDto[];
}

/** EC-44 — "Hoàn tác khi việc khác đã dùng kết quả": `FileService.undoTask()`
 * returns these so the boss is asked about each one, never silently left
 * stale (SPEC.md §5 `task_input`'s own stated purpose). */
export interface DependentTaskWarning {
  taskId: string;
  title: string;
}

export interface UndoTaskResult {
  restoredVersion: FileVersionDto;
  dependentTasks: DependentTaskWarning[];
}

/** `folder.list`'s own result shape — `null` means no working folder has
 * been chosen yet (see `ipc/folder.ts`'s own doc comment on why that's not
 * an error). */
export interface FolderListResult {
  rootPath: string;
  /** The root's own `folder` row id — `FolderTree`'s create/rename affordances
   * at the tree root need this the same way every other folder row needs its
   * own id, since the root itself is never one of `nodes` (its children are). */
  rootFolderId: string;
  nodes: FolderNode[];
}
