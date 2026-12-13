import type { IncomingMessage, ServerResponse } from 'node:http';
import type { KhoPackageSummary, Provider } from '@shared/types';

/**
 * In-memory `/kho` behavior for the mock Gateway (docs/SPEC.md §11: "Gateway
 * giả giả lập được..."; §3's route table lists `/kho` as a Gateway route).
 * Catalog content is read directly from the design artifact's Kho frames
 * (`project/Mazentas - Kho nhân viên.dc.html`, K1's "Nổi bật" cards + K2's
 * detail for "Hằng · Kế toán thuế VN") rather than invented — same "read the
 * design, don't guess copy" rule Phase 2 followed for auth/settings copy.
 *
 * `alreadyInstalledStaffId` is intentionally NOT set here — the Gateway has
 * no idea what is installed locally; `KhoService.list()` (main process)
 * cross-references this catalog against the local `staff` table and fills
 * that field in before handing the result to the renderer (EC-17's "Đã
 * trong đội · Mở chat" chip needs that join, not the catalog itself).
 */

// price in micro-USD, one-off "bộ chuyên môn" fee per month, per the
// design's "99.000đ/tháng" style copy — converted to USD micro at a fixed
// illustrative rate (24,000 VND/USD) since §8's price table is USD-only and
// this field is cosmetic catalog data, not billed through §8's token-cost
// formula.
//
// Round 15 of the gated UI-fidelity cycle: `reviewCount`/`updatedAt`/
// `testScore` added for K2's 4-card stat row (`Đánh giá`/`Lượt cài`/
// `Cập nhật`/`Điểm kiểm tra`). Only Hằng's three values are read verbatim
// off the design source (K2's own frame: "★ 4,8 · 412", "28/11/2026",
// "92/100") — the design's own disclosure note ("Nhân viên, nhà phát
// triển, giá và đánh giá trong trang này là dữ liệu minh hoạ") already
// covers rating/installs/price as illustrative, so the other 4 packages'
// values here are new illustrative figures in the same spirit, not
// invented data presented as real.
type CatalogEntry = Omit<KhoPackageSummary, 'alreadyInstalledStaffId'>;

const CATALOG: CatalogEntry[] = [
  {
    id: 'ke-toan-thue-vn',
    displayName: 'Hằng',
    role: 'Kế toán thuế VN',
    provider: 'CL' as Provider,
    tier: 'Sonnet',
    teacherName: 'Studio Sổ Sách',
    teacherVerified: true,
    hasDocs: true,
    hasFineTune: true,
    priceMicro: 4_125_000, // ~99.000đ/tháng
    rating: 4.8,
    reviewCount: 412, // design's own K2 figure, "★ 4,8 · 412"
    installs: 3200,
    updatedAt: '28/11/2026', // design's own K2 figure
    testScore: 92, // design's own K2 figure, "92/100"
    description: 'Bảng kê, tờ khai GTGT, đối chiếu MST.',
    // Round 16 of the gated UI-fidelity cycle: the design's K2 frame only
    // has this content for Hằng (its one worked example) — read verbatim
    // off the design source, not invented, and deliberately not added to
    // any of the other 4 entries below (no design example exists for
    // them). See `KhoKnowledgeBullet`/`KhoReview`/`KhoRelatedStaffEntry`'s
    // own doc comments in `src/shared/types.ts` for why each shape looks
    // the way it does.
    knowledgeBullets: [
      {
        icon: 'doc',
        title: 'Tài liệu dạy sẵn (42 tài liệu):',
        text: 'Luật Thuế GTGT, Thông tư 80/2021, Nghị định 123/2020 về hoá đơn, 15 mẫu tờ khai mới nhất. Khi trả lời, Hằng trích dẫn đúng trang.',
      },
      {
        icon: 'spark',
        title: 'Huấn luyện chuyên sâu:',
        text: 'đã luyện trên 20.000 bảng kê và hồ sơ thuế ẩn danh, nên quen cách trình bày của cơ quan thuế Việt Nam.',
      },
      {
        icon: 'check',
        title: 'Kiểm tra trước khi lên kho:',
        text: 'làm đúng 92/100 bài thi nghiệp vụ do Mazentas soạn.',
      },
    ],
    reviews: [
      {
        reviewerName: 'Chị Mai',
        reviewerRole: 'hộ kinh doanh',
        stars: 5,
        relativeTime: '2 ngày trước',
        comment: 'Lập bảng kê nhanh, còn chỉ ra hoá đơn thiếu MST mà mình bỏ sót.',
      },
      {
        reviewerName: 'Anh Tuấn',
        reviewerRole: 'kế toán dịch vụ',
        stars: 4,
        relativeTime: '1 tuần trước',
        comment: 'Trích dẫn thông tư rất tiện. Mong có thêm mẫu quyết toán TNCN.',
      },
    ],
    // Design's own 2 example rows, read verbatim (`Quang · Quyết toán
    // TNCN` ★4,7, `Vy · Hoá đơn điện tử` ★4,6) — avatar colors are the
    // design's own literal `background` values for each row's `.av`, not
    // `PROVIDER_COLORS` (these rows aren't provider badges).
    sameDeveloperStaff: [
      { displayName: 'Quang', role: 'Quyết toán TNCN', rating: 4.7, avatarColor: '#EDE9FE' },
      { displayName: 'Vy', role: 'Hoá đơn điện tử', rating: 4.6, avatarColor: '#E2E8F0' },
    ],
  },
  {
    id: 'soan-thao-van-ban',
    displayName: 'Minh',
    role: 'Soạn thảo văn bản',
    provider: 'OA' as Provider,
    tier: 'Luna',
    teacherName: 'LegalMate',
    teacherVerified: true,
    hasDocs: true,
    hasFineTune: false,
    priceMicro: 0,
    rating: 4.7,
    reviewCount: 318,
    installs: 2400,
    updatedAt: '15/11/2026',
    testScore: 95,
    description: 'Hợp đồng, công văn, biên bản.',
  },
  {
    id: 'viet-quang-cao',
    displayName: 'Ngân',
    role: 'Viết quảng cáo',
    provider: 'GK' as Provider,
    tier: '4.7',
    teacherName: 'Chữ Hay Lab',
    teacherVerified: true,
    hasDocs: true,
    hasFineTune: false,
    priceMicro: 2_041_666, // ~49.000đ/tháng
    rating: 4.5,
    reviewCount: 276,
    installs: 2400,
    updatedAt: '02/12/2026',
    testScore: 88,
    description: 'Bài Facebook, mô tả sản phẩm, email.',
  },
  {
    id: 'soat-hop-dong',
    displayName: 'Khoa',
    role: 'Soát hợp đồng',
    provider: 'CL' as Provider,
    tier: 'Opus',
    teacherName: 'LegalMate',
    teacherVerified: true,
    hasDocs: true,
    hasFineTune: true,
    priceMicro: 8_291_666, // ~199.000đ/tháng
    rating: 4.9,
    reviewCount: 142,
    installs: 960,
    updatedAt: '20/11/2026',
    testScore: 97,
    description: 'Tìm điều khoản rủi ro, đề xuất sửa.',
  },
  {
    id: 'quyet-toan-tncn',
    displayName: 'Quang',
    role: 'Quyết toán TNCN',
    provider: 'DS' as Provider,
    tier: 'Flash',
    teacherName: 'Số Thuế Lab',
    teacherVerified: true,
    hasDocs: true,
    hasFineTune: false,
    priceMicro: 0,
    rating: 4.7,
    reviewCount: 164,
    installs: 1100,
    updatedAt: '08/12/2026',
    testScore: 90,
    description: 'Quyết toán thuế thu nhập cá nhân.',
  },
];

/**
 * EC-08 ("Gói bị gỡ khỏi Kho") test-only hook — same narrow convention as
 * `mock-llm-routes.ts`'s `simulate_error` field: there is no real curated
 * marketplace backend to actually delist a package, so a test that needs to
 * prove "an installed staff keeps working after their package disappears
 * from the catalog" mutates this module's in-memory `CATALOG` directly.
 * Never imported by any production code path (`KhoService` only ever calls
 * `khoClient(...)`'s HTTP methods, never this file's exports directly) —
 * grep-confirmed before adding this, same discipline as every prior round's
 * EC work. */
export function removeCatalogEntryForTest(id: string): void {
  const idx = CATALOG.findIndex((c) => c.id === id);
  if (idx >= 0) CATALOG.splice(idx, 1);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

/** Handles one `/kho`/`/kho/:id` GET request. Returns `true` if it did
 * (caller should not fall through to its own 404/501), `false` otherwise —
 * same contract `handleMockAuthRoute` already uses. */
export function handleMockKhoRoute(_req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
  if (pathname === '/kho') {
    sendJson(res, 200, { ok: true, data: CATALOG.map((entry) => ({ ...entry, alreadyInstalledStaffId: null })) });
    return true;
  }
  const match = /^\/kho\/([^/]+)$/.exec(pathname);
  if (match) {
    const entry = CATALOG.find((c) => c.id === match[1]);
    if (!entry) {
      sendJson(res, 404, { ok: false, error: { code: 'not_found', message: `unknown package ${match[1]}` } });
      return true;
    }
    sendJson(res, 200, { ok: true, data: { ...entry, alreadyInstalledStaffId: null } });
    return true;
  }
  return false;
}
