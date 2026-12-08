import csv
import io
import os
import xml.etree.ElementTree as ET

from .models import AttachedFile

from ...logging_config import get_logger, log_call

logger = get_logger(__name__)

try:
    from docx import Document as DocxDocument
    HAS_DOCX = True
except ImportError:
    logger.debug("python-docx not installed — extract_word() unavailable.")
    HAS_DOCX = False

try:
    import openpyxl
    HAS_XLSX = True
except ImportError:
    logger.debug("openpyxl not installed — extract_excel() unavailable.")
    HAS_XLSX = False

try:
    import fitz
    HAS_PDF_TEXT = True
except ImportError:
    logger.debug("pymupdf (fitz) not installed — PDF text extraction unavailable.")
    HAS_PDF_TEXT = False

try:
    from pptx import Presentation
    HAS_PPTX = True
except ImportError:
    logger.debug("python-pptx not installed — extract_pptx() unavailable.")
    HAS_PPTX = False


@log_call
def extract_word(path: str) -> AttachedFile:
    doc = DocxDocument(path)
    lines = []
    body = doc.element.body
    for child in body:
        tag = child.tag.split("}")[-1] if "}" in child.tag else child.tag
        if tag == "p":
            from docx.text.paragraph import Paragraph
            paragraph = Paragraph(child, doc)
            lines.append(paragraph.text)
        elif tag == "tbl":
            from docx.table import Table
            table = Table(child, doc)
            for row in table.rows:
                cells = [cell.text.replace("\n", " ").strip() for cell in row.cells]
                lines.append(" | ".join(cells))
            lines.append("")
    return AttachedFile(path=path, name=os.path.basename(path),
                        file_type="word", claude_content="\n".join(lines))


@log_call
def extract_excel(path: str) -> AttachedFile:
    wb = openpyxl.load_workbook(path, data_only=True)
    parts = []
    for sname in wb.sheetnames:
        ws = wb[sname]
        rows = [[str(cell) if cell is not None else "" for cell in row]
                for row in ws.iter_rows(values_only=True)]
        while rows and all(cell == "" for cell in rows[-1]):
            rows.pop()
        parts.append(f"--- Sheet: {sname} ---")
        buf = io.StringIO()
        csv.writer(buf).writerows(rows)
        parts.extend([buf.getvalue().rstrip(), ""])
    return AttachedFile(path=path, name=os.path.basename(path),
                        file_type="excel", claude_content="\n".join(parts))


@log_call
def extract_pptx(path: str) -> AttachedFile:
    prs = Presentation(path)
    parts = []
    for slide_index, slide in enumerate(prs.slides, start=1):
        parts.append(f"--- Slide {slide_index} ---")
        for shape in slide.shapes:
            if shape.has_text_frame:
                for paragraph in shape.text_frame.paragraphs:
                    text = "".join(run.text for run in paragraph.runs)
                    if text.strip():
                        parts.append(text)
            if shape.has_table:
                for row in shape.table.rows:
                    cells = [cell.text.replace("\n", " ").strip() for cell in row.cells]
                    parts.append(" | ".join(cells))
        parts.append("")
    return AttachedFile(path=path, name=os.path.basename(path),
                        file_type="ppt", claude_content="\n".join(parts))


@log_call
def pdf_page_texts(path: str) -> list[str]:
    """Text for each PDF page (empty if the page has no text layer — e.g. a
    pure scanned-image PDF). Used by the "Extract full text" feature (local,
    no AI) and PDF keyword search."""
    doc = fitz.open(path)
    try:
        return [page.get_text().strip() for page in doc]
    finally:
        doc.close()


@log_call
def extract_pdf(path: str) -> AttachedFile:
    pages = pdf_page_texts(path)
    parts = []
    for page_number, text in enumerate(pages, start=1):
        parts.append(f"--- Trang {page_number} ---")
        parts.append(text or "(trang trống hoặc không có lớp chữ — có thể là PDF quét ảnh)")
    return AttachedFile(path=path, name=os.path.basename(path),
                        file_type="pdf", claude_content="\n".join(parts))


# ── XML (hoá đơn điện tử + XML bất kỳ) ──────────────────────────────────────
#
# Nhận diện lược đồ hoá đơn điện tử Việt Nam phổ biến (<HDon><DLHDon>...>,
# theo Thông tư 78/2021/TT-BTC) và trình bày thành văn bản có nhãn tiếng Việt
# rõ ràng — đặc biệt QUAN TRỌNG là các trường bắt buộc bị THIẾU trong XML gốc
# (VD thiếu <MST> của người bán) phải hiện rõ ra là "(thiếu)" thay vì bị bỏ
# qua âm thầm, để AI/luồng cảnh báo dòng lỗi phát hiện đúng (xem
# modules.common.doc_set / cảnh báo dòng dữ liệu bất thường trong UI).
# XML không đúng lược đồ hoá đơn (bất kỳ file .xml nào khác) vẫn đọc được
# nhờ nhánh dự phòng _render_generic_xml() — không coi .xml lạ là lỗi.

_EINV_NS_STRIP = True  # bỏ namespace (nếu có) khi so khớp tên thẻ, phòng khi nhà cung cấp HĐĐT xuất kèm xmlns


def _local_tag(elem) -> str:
    tag = elem.tag
    return tag.split("}", 1)[1] if "}" in tag else tag


def _child_text(parent, tag_name, default=None):
    if parent is None:
        return default
    for child in parent:
        if _local_tag(child) == tag_name:
            text = (child.text or "").strip()
            return text if text else default
    return default


def _field_line(label, value, required=False):
    if value is None or value == "":
        return f"{label}: (thiếu — không có trong hoá đơn)" if required else None
    return f"{label}: {value}"


def _find_by_tag(root, tag_name):
    for elem in root.iter():
        if _local_tag(elem) == tag_name:
            return elem
    return None


def _render_einvoice(root) -> str:
    dl = _find_by_tag(root, "DLHDon") or root
    tt_chung = _find_by_tag(dl, "TTChung")
    nd_hdon = _find_by_tag(dl, "NDHDon")
    n_ban = _find_by_tag(nd_hdon, "NBan") if nd_hdon is not None else None
    n_mua = _find_by_tag(nd_hdon, "NMua") if nd_hdon is not None else None
    ds_hhdvu = _find_by_tag(nd_hdon, "DSHHDVu") if nd_hdon is not None else None
    t_toan = _find_by_tag(nd_hdon, "TToan") if nd_hdon is not None else None

    lines = ["=== Hoá đơn điện tử ==="]
    for label, val in [
        ("Loại hoá đơn", _child_text(tt_chung, "THDon")),
        ("Ký hiệu mẫu số", _child_text(tt_chung, "KHMSHDon")),
        ("Ký hiệu hoá đơn", _child_text(tt_chung, "KHHDon")),
        ("Số hoá đơn", _child_text(tt_chung, "SHDon")),
        ("Ngày lập", _child_text(tt_chung, "NLap")),
        ("Đơn vị tiền tệ", _child_text(tt_chung, "DVTTe")),
        ("Hình thức thanh toán", _child_text(tt_chung, "HTTToan")),
    ]:
        line = _field_line(label, val)
        if line:
            lines.append(line)

    lines.append("")
    lines.append("--- Người bán ---")
    for label, val, required in [
        ("Tên", _child_text(n_ban, "Ten"), True),
        ("MST", _child_text(n_ban, "MST"), True),
        ("Địa chỉ", _child_text(n_ban, "DChi"), False),
    ]:
        line = _field_line(label, val, required=required)
        if line:
            lines.append(line)

    lines.append("")
    lines.append("--- Người mua ---")
    for label, val, required in [
        ("Tên", _child_text(n_mua, "Ten"), True),
        ("MST", _child_text(n_mua, "MST"), True),
        ("Địa chỉ", _child_text(n_mua, "DChi"), False),
    ]:
        line = _field_line(label, val, required=required)
        if line:
            lines.append(line)

    if ds_hhdvu is not None:
        lines.append("")
        lines.append("--- Hàng hoá / dịch vụ ---")
        lines.append("STT | Tên hàng hoá | ĐVT | Số lượng | Đơn giá | Thành tiền")
        for item in ds_hhdvu:
            if _local_tag(item) != "HHDVu":
                continue
            row = [
                _child_text(item, "STT", ""), _child_text(item, "THHDVu", ""),
                _child_text(item, "DVTinh", ""), _child_text(item, "SLuong", ""),
                _child_text(item, "DGia", ""), _child_text(item, "ThTien", ""),
            ]
            lines.append(" | ".join(row))

    if t_toan is not None:
        lines.append("")
        lines.append("--- Thanh toán ---")
        for label, val in [
            ("Tổng tiền chưa thuế", _child_text(t_toan, "TgTCThue")),
            ("Thuế suất", _child_text(t_toan, "TSuat")),
            ("Tiền thuế GTGT", _child_text(t_toan, "TgTThue")),
            ("Tổng tiền thanh toán", _child_text(t_toan, "TgTTTBSo")),
        ]:
            line = _field_line(label, val)
            if line:
                lines.append(line)

    return "\n".join(lines)


def _render_generic_xml(root, max_depth: int = 6) -> str:
    """Fallback for any .xml that isn't the e-invoice schema above — flattens
    tag/text pairs with indentation so the AI can still read *something*
    instead of the file being skipped outright."""
    lines = []

    def walk(elem, depth):
        if depth > max_depth:
            return
        text = (elem.text or "").strip()
        attrs = " ".join(f'{k}="{v}"' for k, v in elem.attrib.items())
        prefix = "  " * depth
        label = _local_tag(elem) + (f" [{attrs}]" if attrs else "")
        if text:
            lines.append(f"{prefix}{label}: {text}")
        else:
            lines.append(f"{prefix}{label}")
        for child in elem:
            walk(child, depth + 1)

    walk(root, 0)
    return "\n".join(lines)


@log_call
def extract_xml(path: str) -> AttachedFile:
    """Read .xml content: hoá đơn điện tử chuẩn Việt Nam (<HDon>...) được đọc
    có cấu trúc, với các trường bắt buộc còn thiếu hiện rõ "(thiếu)" thay vì
    bị bỏ qua; mọi .xml khác vẫn đọc được qua nhánh tổng quát (tag/giá trị)."""
    tree = ET.parse(path)
    root = tree.getroot()
    text = _render_einvoice(root) if _local_tag(root) == "HDon" else _render_generic_xml(root)
    return AttachedFile(path=path, name=os.path.basename(path),
                        file_type="xml", claude_content=text)
