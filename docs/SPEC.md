# Mazentas AI Workspace: Đặc tả kỹ thuật (Electron)

Dec 7, 2026 · Huy Nguyen

> Bản Markdown này được tạo từ `Mazentas AI Workspace Đặc tả kỹ thuật (Electron).pdf`
> để dùng làm nguồn tham chiếu chung trong repo (theo đúng mục 4 và 12 của tài liệu
> gốc). Nếu có khác biệt, file PDF gốc là bản chốt cuối cùng.

## 1. Mục tiêu và phạm vi

Bản v1 là app desktop Windows viết bằng Electron. Người dùng làm việc với tài liệu
bằng cách chat với một đội nhân viên AI. Thiết kế giao diện là nguồn sự thật:
Mazentas AI Workspace. Claude Code làm đúng theo các màn trong đó, kể cả mã khung
(vd. 14.20) ghi trong tài liệu này.

Người dùng: cá nhân không rành công nghệ, giao diện tiếng Việt. App không dành cho
doanh nghiệp, không có bảng tiến độ hay dashboard.

**Trong v1:**
- Đăng nhập, đăng ký, quên mật khẩu 3 bước, Cài đặt tối giản.
- Chat là trung tâm: kênh Cả đội, chat riêng từng nhân viên, giao việc bằng `@`.
- Phó nhóm Mazen chia việc cho nhân viên, gom kết quả, đưa sếp duyệt.
- Mở và sửa Word, Excel, PowerPoint, PDF, ảnh trong tab. Sửa của AI hiện như track
  changes.
- Kho nhân viên: chọn và cài nhân viên có sẵn. Không có luồng tạo nhân viên trong
  app.
- Lương tính theo giá token thật của từng hãng. Ví trả trước, nạp tiền qua web bên
  ngoài.
- Xử lý đủ 46 tình huống biên đã chốt (mục 9).

**Không làm trong v1:**
- Tạo hoặc huấn luyện nhân viên. Việc này ở một web app riêng cho nhà phát triển.
- Màn thanh toán trong app. Nút "Nạp tiền ↗" chỉ mở trình duyệt.
- Bản macOS, Linux, web. Kiến trúc vẫn phải tách lớp để làm bản web sau.
- Tự đổi hãng AI khi có lỗi. App luôn hỏi sếp.

## 2. Công nghệ

App dùng Electron 45 (bản ổn định mới nhất là 45.6.1, ra ngày 03/12/2026, kèm
Chromium 156 và Node.js 24.23). Toàn bộ mã viết bằng TypeScript ở chế độ strict.
Khi bắt đầu, Claude Code ghim đúng bản vá mới nhất của từng gói trong
`package.json`.

| Lớp | Chọn | Lý do |
|---|---|---|
| Khung app | Electron 45.x | Nhóm đã chọn; bản ổn định mới nhất |
| Dựng và đóng gói | Electron Forge + plugin Vite | Công cụ chính thức của Electron; có bộ cài Windows |
| Ngôn ngữ | TypeScript strict | Kiểu dữ liệu dùng chung giữa main và renderer |
| Giao diện | React + Vite, CSS variables | Token màu, font, lề lấy đúng từ bản thiết kế v4 |
| Trạng thái UI | Zustand | Nhẹ, đủ cho app cá nhân |
| Cơ sở dữ liệu cục bộ | SQLite qua better-sqlite3, Drizzle ORM | Chạy trong main process, có migration |
| Tìm kiếm tài liệu (RAG) | sqlite-vec trong cùng file SQLite | Chỉ mục nằm trên máy |
| Đọc và ghi file | mammoth và docx (Word), exceljs (Excel), pdfjs-dist (PDF), pptxgenjs (PowerPoint), sharp (ảnh) | Thuần JavaScript, không cần Office |
| Trình soạn Word | TipTap (ProseMirror) có track changes | Hiện sửa của AI để chấp nhận hoặc từ chối |
| Lưu khoá bí mật | safeStorage của Electron | Mã hoá bằng DPAPI của Windows |
| Kiểm thử | Vitest (đơn vị), Playwright cho Electron (giao diện) | |
| Cập nhật app | update-electron-app hoặc electron-updater | Tự cập nhật khi có bản mới |

Quy ước giao diện: màu chính `#4F46E5`, font Inter, thanh bên rộng 248px, panel AI
rộng 340px, nội dung rộng tối đa 1240px. Hãng AI chỉ hiện bằng chữ viết tắt (CL, OA,
DS, GL, GK), không dùng logo. Mọi chữ trên giao diện là tiếng Việt và nằm trong file
`locales/vi.json`.

## 3. Kiến trúc

App chia làm bốn lớp. Renderer chỉ vẽ giao diện, mọi việc chạm vào file, mạng hay cơ
sở dữ liệu đều nằm ở main process hoặc worker. Các lời gọi AI đi qua máy chủ
Mazentas Gateway. Gateway giữ khoá của các hãng, tính tiền theo token và trừ vào ví.

```
┌──────────────── Máy người dùng (Windows) ────────────────┐
│ Renderer (React)        ← giao diện, không có Node        │
│    │  window.mazentas.* (contextBridge, có kiểu)          │
│ Preload                 ← chỉ lộ API đã khai báo           │
│    │  ipcRenderer.invoke / on                              │
│ Main process                                               │
│    ├─ AuthService     ├─ ChatService   ├─ FileService      │
│    ├─ AgentRuntime    ├─ WalletService ├─ KhoService       │
│    ├─ TaskQueue + FileLock          ├─ Notifier/Tray        │
│    └─ SQLite (better-sqlite3 + sqlite-vec)                 │
│ utilityProcess workers  ← đọc/ghi Office, PDF, OCR, RAG     │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTPS + SSE (token phiên)
┌───────────────────────────┴──────────────────────────────┐
│ Mazentas Gateway: /auth  /wallet  /llm  /kho  /prices      │
│   └─ gọi CL, OA, DS, GL, GK bằng khoá của Mazentas          │
└──────────────────────────────────────────────────────────┘
```

**Luồng một yêu cầu:**
1. Sếp gửi tin trong chat. Renderer gọi `chat.send`.
2. `ChatService` lưu tin, `AgentRuntime` đưa cho Mazen (Phó nhóm).
3. Mazen chia việc thành các task. `TaskQueue` xếp hàng, `FileLock` khoá file mỗi
   task cần.
4. Mỗi task gọi Gateway `/llm/stream` với hãng và cấp của nhân viên đó. Kết quả trả
   về từng đoạn qua SSE và hiện ngay trong chat.
5. Gateway trả số token đọc và viết. `WalletService` ghi chi phí và kiểm tra hạn
   mức.
6. Kết quả vào khay "Chờ sếp duyệt". File chỉ bị ghi khi sếp bấm Duyệt.

Giả định: Gateway là dịch vụ riêng, không nằm trong repo này. Repo app có một
Gateway giả (mock) chạy cục bộ để làm và kiểm thử trước. Hợp đồng API của Gateway
nằm ở mục 7 và 8.

## 4. Cấu trúc thư mục

Repo là một app Electron Forge. Kiểu dữ liệu và tên kênh IPC dùng chung nằm trong
`src/shared`.

```
mazentas/
  CLAUDE.md               quy tắc cho Claude Code (lấy từ mục 12)
  docs/SPEC.md            bản Markdown của tài liệu này
  forge.config.ts
  src/
    main/
      index.ts            tạo cửa sổ, tray, đăng ký IPC
      ipc/                mỗi file một nhóm: auth, chat, file, team, kho, wallet, settings
      services/           AuthService, ChatService, FileService, WalletService, KhoService
      agents/              AgentRuntime, deputy.ts (Mazen), staff.ts, prompts/, tools/
      queue/               TaskQueue, FileLock, crash-recovery.ts
      gateway/             client.ts (HTTP + SSE), mock-server.ts
      db/                  schema.ts (Drizzle), migrations/
      workers/             office.ts, pdf.ts, ocr.ts, rag-index.ts (utilityProcess)
    preload/index.ts       contextBridge: window.mazentas
    renderer/
      app/                 router, layout (sidebar 248, AI panel 340)
      screens/             auth/, home/, chat/, team/, kho/, settings/, editors/
      components/          TaskCard, ReviewCard, SystemNotice, FileChip, Toast...
      styles/tokens.css    màu, font, lề theo thiết kế v4
      locales/vi.json
    shared/
      types.ts  ipc-channels.ts  prices.ts  rules.ts
  tests/
    unit/   e2e/   fixtures/  (file Word, Excel, PDF mẫu)
```

## 5. Mô hình dữ liệu

Mọi dữ liệu nằm trong một file SQLite ở `%APPDATA%/Mazentas/mazentas.db`. Số dư ví
và bảng giá gốc nằm trên Gateway; SQLite chỉ lưu bản sao để hiển thị. Tiền lưu bằng
số nguyên micro-USD (1 USD = 1.000.000) để không sai số làm tròn.

| Bảng | Trường chính | Ghi chú |
|---|---|---|
| `staff` | id, display_name, role, is_deputy, provider (CL/OA/DS/GL/GK), tier, backup_providers (JSON), kho_package_id, package_version, teacher_name, monthly_limit_micro, status (active/paused/stopped) | Mazen có is_deputy=1, backup=OA·Sol, DS·Pro |
| `channel` | id, kind (team/dm), staff_id (null với kênh Cả đội) | Một kênh Cả đội, mỗi nhân viên một DM |
| `message` | id, channel_id, author (boss/staff_id/system), kind (text/task_card/review_card/system_notice/choice), body_json, created_at | |
| `system_notice` | — | dùng cho thông báo của app (vd. 14.38) |
| `task` | id, parent_task_id, assignee_staff_id, status (queued/running/waiting_file/stopped/done/needs_review/approved/rejected), step_index, checkpoint_json, cost_micro, machine_id, created_at | step_index và checkpoint để chạy tiếp sau sự cố |
| `task_input` | task_id, file_id, mode (read/write) | Task nào dùng file nào; dùng để tìm task bị ảnh hưởng (EC-44) |
| `file` | id, path, folder_id, hash, mtime, locked_by_task_id | hash và mtime để phát hiện sửa ngoài app (EC-04) |
| `file_version` | id, file_id, created_at, author (boss/staff_id/old), path_snapshot, approved_task_id | Lưu 30 ngày, dùng cho Lịch sử phiên bản (14.37) và Hoàn tác (14.34) |
| `change_set` | id, task_id, file_id, ops_json, status (pending/accepted/rejected) | Các sửa kiểu track changes chờ duyệt |
| `revision_round` | task_id, round, note | Đếm vòng "Yêu cầu sửa" (EC-13) |
| `usage` | id, task_id, staff_id, provider, tier, tokens_in, tokens_out, cost_micro, at | Mỗi lần gọi Gateway một dòng |
| `notebook` | id, staff_id, text, source_message_id, created_at | Sổ tay; xem, sửa, xoá được |
| `folder` | id, path, is_default | Thư mục làm việc |
| `rag_chunk` | id, kho_package_id, text, embedding (sqlite-vec) | Chỉ mục tài liệu dạy sẵn của gói |
| `setting` | key, value | Ngôn ngữ, thư mục mặc định, quyền riêng tư |

## 6. Màn hình và luồng

Mỗi màn dưới đây làm đúng theo khung cùng mã trong bản thiết kế. Trang "Flow tổng"
trong bản thiết kế là bản đồ điều hướng: nút nào dẫn tới màn nào. Chỗ nào giao diện
có thể là một thẻ trong chat thì làm thẻ, không mở màn riêng.

| Khu vực | Khung thiết kế | Route / thành phần | Ghi chú |
|---|---|---|---|
| Đăng nhập, đăng ký, kích hoạt | Electron E1 (1.1–1.6) | `/auth/*` | |
| Quên mật khẩu | 1.7 email → 1.8 mã → 1.9 mật khẩu mới | `/auth/forgot/:step` | Câu báo trung tính khi email không có tài khoản; đếm ngược Gửi lại mã |
| Mở app lần đầu, trang chủ | E2, E3 | `/home` | Nút "+" tab mới mở E2 |
| Chat và đính kèm file | E4–E6 | `/chat/:channelId` | Đính file mở tab editor |
| Thanh bên 3 chế độ | E5 | Sidebar | Chat · Thư mục · Đội |
| Kết quả, sửa dòng gắn cờ | E7, E8 | ReviewCard | Duyệt / Yêu cầu sửa |
| Thư mục, đổi tên và tạo thư mục con tại chỗ | E10 (10.6–10.9) | FolderTree | Enter lưu, Esc huỷ; báo trùng tên |
| Trạng thái và hộp thoại hệ thống, ví | E11 (11.4, 11.5, 11.10) | SystemDialog | Nạp tiền ↗ mở trình duyệt |
| Cài đặt | E12 (12.1–12.3) | `/settings` | Tài khoản, ngôn ngữ, thư mục mặc định, quyền riêng tư, đăng xuất; đổi mật khẩu cần mật khẩu cũ |
| Yêu cầu sửa → chat riêng | E13 | `/chat/dm/:staffId?prefill=` | Câu nhắn điền sẵn, sếp vẫn là người gửi |
| Tình huống biên | E14 (14.1–14.39) | Thẻ trong chat | Xem mục 9 |
| Đội nhân viên | Đội S1–S5 | `/team`, panel hồ sơ trong DM | Hồ sơ: trường, lương, thầy chuyên môn, quyền, sổ tay |
| Bảng dịch khái niệm | Đội S6 | Tooltip "Thật ra là gì" | Mỗi khái niệm công sở có giải thích kỹ thuật |
| Kho nhân viên | Kho K1–K3 | `/kho`, `/kho/:id` | Cài một chạm; thẻ "Đã trong đội · Mở chat" |
| Trình soạn | Editors: Word, Excel, PowerPoint từ PDF, PDF trích dẫn, Lưu & lịch sử | `/editor/:fileId` | Ribbon tiếng Việt, track changes |
| Nghiệp vụ mẫu | Thuế, BHXH, Công văn | Bộ test kịch bản | Dùng làm kịch bản kiểm thử đầu-cuối |

**Nguyên tắc giao diện bắt buộc:**
- Chip gợi ý chỉ điền sẵn vào ô chat, nối sau chữ đã gõ. Không tự gửi.
- Avatar AI luôn có nhãn AI. Không giả cảm xúc.
- Không có ô viết system prompt, không có sơ đồ kéo thả.
- Mỗi lần ghi vào sổ tay đều báo kèm nút hoàn tác.

## 7. Agent: Phó nhóm và nhân viên

Mazen là agent điều phối, chạy trên CL · Opus, có hai hãng dự phòng là OA · Sol và
DS · Pro. Mỗi nhân viên là một sub-agent cài từ Kho, có một hãng và cấp cố định.
`AgentRuntime` chạy vòng lặp gọi công cụ (tool use) kiểu chuẩn: gọi mô hình, thực
thi công cụ, trả kết quả, lặp lại.

**Vai trò của Mazen:**
1. Đọc tin của sếp và bối cảnh kênh.
2. Chọn nhân viên phù hợp và tạo task con. Tin có `@Tên` thì giao thẳng người đó.
   `@` chỉ hiện người trong đội; tên không có thì Mazen gợi ý người trong Kho.
3. Ước tính chi phí trước khi giao. Ví không đủ thì không giao, báo sếp và đưa hai
   lựa chọn: Nạp tiền ↗ hoặc Để sau.
4. Kiểm tra kết quả của nhân viên, gắn cờ số liệu chưa đối chiếu, rồi đưa vào khay
   Chờ sếp duyệt.

**Công cụ nhân viên được dùng** (kiểm tra quyền ở main process, không tin mô hình):

| Công cụ | Làm gì | Ghi file? |
|---|---|---|
| `read_file` | Đọc nội dung file đã được cấp | Không |
| `search_docs` | Tìm trong tài liệu dạy sẵn (RAG), trả kèm trích dẫn | Không |
| `propose_edit` | Tạo change_set kiểu track changes | Chỉ khi sếp duyệt |
| `create_file` | Tạo file mới dạng nháp | Chỉ khi sếp duyệt |
| `ask_boss` | Hỏi sếp một câu có lựa chọn | Không |
| `remember` | Đề xuất ghi sổ tay; app thông báo kèm Hoàn tác | Không |

`Gateway /llm/stream`: gửi `{staff_id, provider, tier, messages, tools, task_id}`,
nhận SSE gồm các sự kiện `delta`, `tool_call`, `usage {tokens_in, tokens_out,
cost_micro}`, `error {code}`. Mã lỗi tối thiểu: `provider_down`, `wallet_empty`,
`limit_reached`, `session_expired`, `rate_limited`.

**Hãng AI bị lỗi (Huy chốt 07/12):**
- Nhân viên: tự báo trong chat là đã dừng hoạt động. App hỏi sếp: đợi hãng chạy lại
  hay tạm làm bằng hãng khác (14.2, 14.18). Không bao giờ tự đổi.
- Mazen: app (không phải Mazen) đăng thông báo hệ thống và hỏi: Chuyển sang OA ·
  Sol, Chuyển sang DS · Pro, hoặc Đợi CL (14.38). Khi CL chạy lại, app hỏi có
  chuyển về không (14.39). Trong lúc chờ, sếp vẫn giao việc trực tiếp bằng `@Tên`.
- Trước khi gửi file có CCCD hoặc MST sang một hãng mới, hỏi lại sếp (14.9, 14.18).

## 8. Ví, lương token và hạn mức

Lương của nhân viên là giá thật của hãng cho 1 triệu token đọc và 1 triệu token
viết. App lấy bảng giá từ Gateway `/prices` mỗi lần mở và mỗi 6 giờ; bảng trong
`src/shared/prices.ts` chỉ là giá mặc định khi mất mạng. Chi phí mỗi lần gọi =
`tokens_in × giá đọc + tokens_out × giá viết`, chia 1.000.000.

| Hãng · cấp | Đọc (USD/1M) | Viết (USD/1M) |
|---|---|---|
| CL · Haiku | 0,10 | 0,50 |
| CL · Sonnet | 2 | 10 |
| CL · Opus | 4 | 20 |
| OA · Luna | 0,10 | 0,50 |
| OA · Sol | 2 | 10 |
| OA · Astra | 8 | 40 |
| DS · Flash | 0,30 | 1,20 |
| DS · Pro | 1,32 | 3,96 |
| GL · Flash | 0,15 | 0,50 |
| GL · 5.4 | 1,40 | 4,40 |
| GK · 4.3 | 1,25 | 2,50 |
| GK · 4.7 | 2 | 6 |

Giá tra ngày 04/12/2026, giá DS là giá giờ cao điểm. Khi Gateway báo giá mới, hồ sơ
nhân viên hiện dòng giá mới kèm ngày áp dụng (EC-15).

**Quy tắc ví (Huy chốt 07/12):**
- Việc mới: nếu chi phí ước tính lớn hơn số dư, Mazen không giao, đưa Nạp tiền ↗ /
  Để sau (14.6).
- Ví về 0 khi đang chạy: dừng ngay, giữ phần đã làm (checkpoint), không cho âm
  (14.20). Không có khoản dự phòng.
- Sau khi nạp: số dư cập nhật khi Gateway xác nhận; app hỏi sếp có chạy tiếp việc
  đã dừng không (14.8). Tiền nạp chưa về thì hiện trạng thái chờ.
- Sắp hết: báo trước khi số dư dưới 1 USD (11.10).
- Hạn mức tháng của nhân viên: chạm hạn mức thì không nhận việc mới; việc đang
  chạy được làm xong, vượt tối đa 10% (14.7).
- Hai máy cùng tài khoản: dùng chung ví trên Gateway; mỗi task ghi `machine_id` và
  chỉ chạy trên một máy (14.32).
- Nạp tiền: `shell.openExternal` tới trang thanh toán web. App không bao giờ nhận
  số thẻ.

## 9. Quy tắc tình huống biên

Cả 46 tình huống đều đã có khung thiết kế và đã được Huy chốt ngày 07/12/2026. Mỗi
dòng cần ít nhất một test đầu-cuối đặt tên theo mã, vd. `ec-05-wallet-zero.spec.ts`.
Chi tiết từng tình huống nằm trong Báo cáo tình huống biên.

**EC-47 (bổ sung 2026-12-11):** một tình huống thứ 47, phát hiện qua đọc code trực
tiếp trong lúc build Phase 5 — không thuộc 46 ca Huy đã chốt, không có trong Báo cáo
tình huống biên gốc. Cũng cần test đầu-cuối/đơn vị như các ca khác. Xem dòng EC-47
trong bảng dưới để biết chi tiết.

**Năm quy tắc chung, áp dụng mọi nơi:**
1. Không tự quyết thay sếp. Dừng việc, đổi hãng, ghi đè file, gửi dữ liệu nhạy cảm
   sang hãng mới đều phải hỏi.
2. Không mất phần đã làm. Task dừng ở bước hiện tại, lưu checkpoint, chỉ chạy tiếp
   khi sếp bảo.
3. File chỉ ghi khi sếp duyệt. Mọi lần ghi tạo một `file_version`, giữ 30 ngày,
   hoàn tác được.
4. Mỗi file một người giữ. Người sau xếp hàng. Giữ quá 10 phút thì Mazen báo sếp
   và đề xuất nhả, không tự nhả.
5. Thông báo đúng người nói. Nhân viên tự báo việc của mình; sự cố của app hoặc
   của Mazen thì app đăng `system_notice`.

| Mã | Tình huống | Mức | Khung | Cách xử lý |
|---|---|---|---|---|
| EC-01 | Mất mạng khi nhân viên đang làm | Cao | 14.1 | Tạm dừng mọi task, tự thử lại, giữ checkpoint |
| EC-02 | Đăng xuất khi việc đang chạy | Cao | 12.2, 14.35 | Liệt kê việc, hỏi dừng hay đợi xong |
| EC-03 | Xoá, đổi tên file đang có người sửa | Cao | 14.3 | Xoá phải đợi, đổi tên bị khoá |
| EC-04 | File bị sửa bên ngoài app | Cao | 14.4 | So hash, lưu kết quả thành bản mới |
| EC-05 | Ví không đủ cho việc mới hoặc về 0 giữa việc | Cao | 14.6, 14.20, 11.10 | Mục 8 |
| EC-06 | Gửi file có CCCD, MST | Cao | 14.9, 12.1 | Phát hiện, hỏi trước khi gửi, cho che |
| EC-07 | Kết quả sai nhưng trông chắc chắn | Cao | 14.11, 14.17 | Gắn cờ số chưa đối chiếu, tô cam ô |
| EC-08 | Gói bị gỡ khỏi Kho | Cao | 14.13 | Nhân viên đã cài làm tiếp với bản đang có |
| EC-09, EC-11 | `@` người ngoài đội, không ai phù hợp | TB | 14.12 | Mazen gợi ý người từ Kho |
| EC-10 | Hai nhân viên cùng một file | TB | 14.3 | Xếp hàng theo FileLock |
| EC-12 | Hãng của nhân viên lỗi | TB | 14.2 | Nhân viên báo dừng, app hỏi |
| EC-13 | Yêu cầu sửa lặp mãi | TB | 14.15 | Từ vòng 3: gợi ý cách khác, hiện chi phí đã tốn |
| EC-14 | Chạm hạn mức tháng | TB | 14.7 | Vượt tối đa 10% để xong việc đang chạy |
| EC-15 | Hãng đổi giá | TB | 14.14, Đội S3 | Báo trong chat, hồ sơ có ngày áp dụng |
| EC-16 | Gói có bản mới | TB | 14.13 | Hỏi cập nhật, không tự cập nhật |
| EC-17 | Cài người đã có trong đội | TB | 14.14, Kho K1 | Thẻ "Đã trong đội · Mở chat" |
| EC-18 | Nạp tiền chưa về ví | TB | 14.8 | Trạng thái chờ xác nhận |
| EC-19 | Đổi tên trùng | TB | 10.9 | Báo ngay trong ô đổi tên |
| EC-20 | Thư mục làm việc bị mất | TB | 14.5, M1 | Hỏi chọn lại thư mục |
| EC-21 | File quá lớn, hỏng, có mật khẩu | TB | 14.10 | Báo rõ lý do, không gửi |
| EC-22 | Cùng file mở hai tab | TB | 14.26 | Chuyển sang tab đã mở |
| EC-23 | Đổi mật khẩu khi đã đăng nhập | TB | 12.3 | Cần mật khẩu cũ |
| EC-24 | Đóng cửa sổ khi việc đang chạy | TB | 14.16, 14.30 | Hỏi: dừng và thoát, hoặc thu xuống khay |
| EC-25, EC-26 | Gửi lại mã, email chưa đăng ký | Thấp | 1.7, 1.8 | Đếm ngược, câu trung tính |
| EC-27, EC-29 | Tắt lịch sử chat; đổi ngôn ngữ khi việc đang chạy | Thấp | 12.1 | Ghi chú ngay trong Cài đặt |
| EC-28 | Duyệt dở rồi đóng tab | Thấp | 14.27 | Mở lại hiện các chỗ chưa duyệt |
| EC-30 | Bấm gợi ý khi ô chat đã có chữ | Thấp | 14.28 | Nối sau chữ đã gõ |
| EC-31 | Nhiều việc cùng chạy khi ví về 0 | Cao | 14.20 | Dừng tất cả, không cho âm |
| EC-32 | Đổi hãng, dữ liệu tới hãng mới | Cao | 14.18 | Hỏi lại với file nhạy cảm, hiện giá |
| EC-33 | App tắt đột ngột, máy ngủ | Cao | 14.19 | Mở lại hỏi chạy tiếp từ checkpoint |
| EC-34 | Hàng chờ file bị kẹt | TB | 14.21 | Quy tắc chung số 4 |
| EC-35 | Thông báo khi app ở khay | TB | 14.22 | Notification Windows, bấm mở đúng chat |
| EC-36 | CCCD trong ảnh scan | TB | 14.23 | Không che được thì không gửi trang đó |
| EC-37 | Đổi thư mục mặc định khi việc đang chạy | TB | 14.24 | Việc đang chạy giữ thư mục cũ |
| EC-38, EC-39 | Xoá file sau khi dừng việc; tên bản trùng | Thấp | 14.25 | Lưu thành "(Thu 2)" trước khi xoá |
| EC-40 | Sếp sửa file nhân viên đang giữ | TB | 14.31 | Để nhân viên xong, hoặc sếp sửa luôn rồi nhân viên đọc lại |
| EC-41 | Một tài khoản trên hai máy | TB | 14.32 | Mục 8 |
| EC-42 | Phiên đăng nhập hết hạn khi ở khay | Thấp | 14.33 | Task tạm dừng, app báo, đăng nhập lại |
| EC-43 | Duyệt rồi mới thấy sai | TB | 14.34, 11.5 | Hoàn tác, giữ bản đã duyệt thành bản sao |
| EC-44 | Hoàn tác khi việc khác đã dùng kết quả | TB | 14.36 | Tìm task qua `task_input`, hỏi làm lại |
| EC-45 | Lịch sử phiên bản | TB | 14.37 | Thẻ trong chat, Khôi phục từng bản |
| EC-46 | Hãng của Mazen lỗi | TB | 14.38, 14.39 | Mục 7 |
| EC-47 | Duyệt sửa file do AI đề xuất nhưng file không đổi | Cao | — (mới, không thuộc 46 ca Huy chốt 07/12) | `propose_edit` không gửi kèm chi tiết sửa (`ops`); khi sếp bấm Duyệt, lỗi bị nuốt lặng lẽ, change_set báo đã duyệt nhưng byte file không đổi. Phát hiện 2026-12-11 qua đọc code trực tiếp (`mock-llm-routes.ts`, `tools.ts`, `file-service.ts`), không phải từ báo cáo tình huống biên gốc. Cách xử lý: `propose_edit` (cả phía mock LLM và tool handler) phải tạo `ops` thật đúng định dạng `ChangeOp[]` trước khi ghi `change_set`; test tái hiện tại `tests/unit/propose-edit-ops-shape-bug.spec.ts` (TC-UNIT-033/TC-EC-47 trong `docs/test-plan/TEST_CASES.md`), hiện đang đỏ (fail) có chủ đích, sẽ xanh khi sửa xong. |

## 10. Bảo mật

Renderer không được chạm Node, file hay mạng. Mọi quyền kiểm tra ở main process.

- `BrowserWindow`: `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`, `webSecurity: true`. Bật các fuse của Electron: tắt
  `RunAsNode`, bật `EnableCookieEncryption`, bật kiểm tra ASAR.
- Content-Security-Policy chặt: chỉ `self`; `connect-src` chỉ tới Gateway.
- Preload chỉ lộ hàm đã khai báo trong `ipc-channels.ts`. Mỗi handler kiểm tra dữ
  liệu vào bằng `zod` và kiểm tra người gọi (`event.senderFrame`).
- `FileService` chỉ đọc ghi trong thư mục sếp đã chọn. Chuẩn hoá đường dẫn, chặn
  `..` và symlink ra ngoài.
- Chặn mở cửa sổ mới và điều hướng lạ; link ngoài chỉ mở bằng
  `shell.openExternal` với danh sách domain cho phép.
- Token phiên lưu bằng `safeStorage`. App không giữ khoá API của hãng nào.
- Dữ liệu nhạy cảm (CCCD, MST, lương, số tài khoản) không tự vào sổ tay. Trước khi
  gửi lên Gateway, bộ quét cục bộ phát hiện và hỏi sếp (EC-06).
- Không ghi nội dung file hay tin chat vào log. Log chỉ ghi mã sự kiện và id.
- Không có câu cam kết riêng tư kiểu "file không rời máy" trên giao diện, vì sẽ có
  bản web (Huy chốt 07/12).

## 11. Kiểm thử, đóng gói, cập nhật

Mỗi giai đoạn chỉ xong khi các lệnh kiểm tra dưới đây đều qua.

| Lệnh | Kiểm tra gì |
|---|---|
| `npm run typecheck` | TypeScript strict, không lỗi |
| `npm run lint` | ESLint, không cảnh báo |
| `npm test` | Vitest: dịch vụ, tính tiền, FileLock, TaskQueue, quy tắc ví |
| `npm run e2e` | Playwright cho Electron: luồng chính và test `ec-XX-*` với Gateway giả |
| `npm run make` | Electron Forge tạo bộ cài Windows |

Gateway giả (`src/main/gateway/mock-server.ts`) giả lập được từng mã lỗi ở mục 7,
mất mạng, ví về 0 và giá đổi. Test không bao giờ gọi hãng AI thật.

Dữ liệu mẫu: `tests/fixtures/` có hóa đơn, bảng lương, hợp đồng lao động, file
scan, file có mật khẩu. Kịch bản Thuế, BHXH, Công văn trong trang Nghiệp vụ là bộ
test đầu-cuối mẫu.

Đóng gói và cập nhật: bộ cài Windows ký số (code signing), tự cập nhật qua kênh
phát hành. Khi có bản mới mà việc đang chạy, chỉ cài lúc sếp thoát app. Migration
SQLite chạy khi khởi động, sao lưu file DB trước.

## 12. Lộ trình cho Claude Code

Claude Code làm lần lượt 8 giai đoạn, mỗi giai đoạn một nhánh và một pull request.
Chỉ sang giai đoạn sau khi tiêu chí xong đã đạt và các lệnh ở mục 11 đều qua.

| # | Giai đoạn | Việc chính | Xong khi |
|---|---|---|---|
| 1 | Khung app | Forge + Vite + React + TypeScript, cửa sổ bảo mật (mục 10), tokens.css, vi.json, SQLite + migration, Gateway giả | App mở được, CI chạy đủ 5 lệnh |
| 2 | Tài khoản | E1 đăng nhập, đăng ký, quên mật khẩu 3 bước; E12 Cài đặt | Test EC-23, EC-25, EC-26 qua |
| 3 | Chat và đội | Thanh bên 3 chế độ, kênh Cả đội, DM, `@`, hồ sơ nhân viên, Kho K1–K3 | Cài được nhân viên từ Kho giả và chat với họ |
| 4 | Agent | AgentRuntime, Mazen chia việc, công cụ mục 7, stream SSE, TaskQueue, FileLock | Giao một việc Excel, nhận kết quả vào khay duyệt |
| 5 | File và trình soạn | Thư mục, đọc ghi Office/PDF/ảnh, editor Word và Excel có track changes, lịch sử phiên bản | Duyệt, Yêu cầu sửa, Hoàn tác chạy đúng |
| 6 | Ví và lương | WalletService, bảng giá, hạn mức, Nạp tiền ↗ | Test EC-05, EC-14, EC-15, EC-18, EC-31, EC-41 qua |
| 7 | Tình huống biên còn lại | Mọi khung E14, khay hệ thống, thông báo Windows, khôi phục sau sự cố, hãng dự phòng của Mazen | Đủ 46 test ec-XX qua |
| 8 | Phát hành | Ký số, bộ cài, tự cập nhật, kiểm tra hiệu năng | Cài trên máy Windows sạch và chạy được kịch bản Thuế |

**Nội dung nên đưa vào `CLAUDE.md`:**
- Đọc `docs/SPEC.md` trước khi làm. Bản thiết kế là nguồn sự thật cho giao diện;
  khi spec và thiết kế khác nhau thì hỏi, không tự đoán.
- Không thêm màn, nút hay dashboard ngoài thiết kế. Việc gì ra lệnh được bằng chat
  thì làm trong chat.
- Mọi chữ trên giao diện lấy từ `vi.json`, không viết cứng.
- Không tắt hay bỏ qua test để CI xanh. Test không gọi hãng AI thật.
- Mọi quyết định thay sếp (dừng, đổi hãng, ghi file) phải qua một lựa chọn trên
  giao diện.

## 13. Nguồn

- Electron Releases: Electron 45.6.1, ngày 03/12/2026, Chromium 156, Node.js
  24.23.
- Thiết kế Mazentas AI Workspace: trang Electron, Flow tổng, Đội, Kho, Editors,
  Nghiệp vụ.
- Báo cáo tình huống biên: 46 tình huống và các quyết định của Huy.
- Tài liệu Context của dự án (MazentasAIWorkspaceContext.md, 03/12/2026): nguyên
  tắc sản phẩm.
- Giá token: bảng giá công khai của các hãng, tra ngày 04/12/2026.
