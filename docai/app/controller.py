"""Non-UI orchestration between `rpc_server` (Electron UI) and the `modules`/
`pipeline` layer — kept separate so network calls + applying file edits
aren't mixed into a QWidget.
"""
import base64
import re
from pathlib import Path
from typing import Optional

from ..account import api_client
from ..modules.image import ops as image_ops
from ..pipeline.editing import EditError, apply_edits, document_outline

from ..logging_config import get_logger, log_call

logger = get_logger(__name__)

_MAX_PDF_ATTACH_BYTES = 30 * 1024 * 1024

# File mode only keeps ONE file "open" at a time (`_current_path` in
# MainWindow) — there was previously no way for an edit command like "chèn
# logo.png vào slide 1" to tell the AI where logo.png actually lives, so it
# had to stop and ask for the path instead of just doing it (SAN-16). Most of
# the time the referenced image sits right next to the file being edited
# (same folder a user prepared it in), so resolve it there before asking.
_IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".bmp", ".webp", ".gif")
# (?<!\S)...(?!\S) = bounded by whitespace/start/end, not \b — a plain \b
# would let the greedy run swallow the whole sentence up to the filename
# (Vietnamese text is full of \w characters and spaces, both of which a
# naive [\w\- .]+ class would happily eat straight through).
_IMAGE_FILENAME_RE = re.compile(
    r"(?<!\S)[^\s\"']+(?:" + "|".join(re.escape(ext) for ext in _IMAGE_EXTS) + r")(?!\S)",
    re.IGNORECASE)


@log_call
def _resolve_referenced_images(text: str, current_path: str) -> dict[str, str]:
    """Image filenames mentioned in `text` (e.g. "chèn logo.png...") that
    exist next to `current_path` → {filename: absolute_path}. Only resolves
    files that are actually there; never guesses a path that doesn't exist."""
    found: dict[str, str] = {}
    folder = Path(current_path).parent
    for match in _IMAGE_FILENAME_RE.finditer(text or ""):
        name = match.group(0).strip()
        candidate = folder / name
        if name not in found and candidate.is_file():
            found[name] = str(candidate)
    return found


@log_call(log_result=False)  # result contains the whole file as base64 — too large to log
def build_attachment(path: str, file_type: str) -> Optional[dict]:
    """Read the currently open PDF/image file and base64-encode it so Claude
    Vision can read it directly. Returns None if it can't be read or isn't a
    supported file type — the server can still reply, it just won't have any
    file content to reference."""
    try:
        if file_type == "pdf":
            data = Path(path).read_bytes()
            if len(data) > _MAX_PDF_ATTACH_BYTES:
                logger.warning(
                    "PDF attachment too large, skipping: path=%s size=%d bytes (max %d)",
                    path, len(data), _MAX_PDF_ATTACH_BYTES)
                return None
            return {
                "kind": "pdf", "media_type": "application/pdf",
                "data_b64": base64.b64encode(data).decode("ascii"),
            }
        if file_type == "image":
            data_b64, media_type = image_ops.b64_for_vision(path)
            return {"kind": "image", "media_type": media_type, "data_b64": data_b64}
    except Exception:
        logger.exception(
            "Failed to build attachment: path=%s file_type=%s", path, file_type)
        return None
    return None


@log_call
def request_edit(text: str, path: str, ftype: str, history: list) -> dict:
    """Runs on a background thread: sends the document structure + request
    to the server, then applies the edit commands Claude returns. An empty
    `edits` means it wasn't an edit request."""
    try:
        outline = document_outline(path, ftype)
    except EditError as exc:
        raise api_client.ApiError(str(exc), "outline_failed")

    # PPT is the only format with an "insert_image" op — if the request
    # names an image file that actually sits next to the open file, resolve
    # it now so the AI can use it directly instead of asking for a path.
    if ftype == "ppt":
        referenced = _resolve_referenced_images(text, path)
        if referenced:
            hint = "\n\nẢNH THAM CHIẾU CÓ SẴN (nếu yêu cầu có nhắc tên các ảnh này, dùng " \
                   "ĐÚNG đường dẫn sau cho image_path, KHÔNG hỏi lại đường dẫn):\n" + \
                   "\n".join(f"- {name}: {abs_path}" for name, abs_path in referenced.items())
            outline = (outline or "") + hint

    # Images don't have a text "structure" like Word/Excel — attach the
    # image content itself so Claude can still answer questions that aren't
    # edit commands (e.g. "what is this a photo of") instead of only seeing
    # a size/dimensions outline.
    attachment = build_attachment(path, ftype) if ftype == "image" else None

    data = api_client.edit_file(text, Path(path).name, ftype, outline, history,
                                attachment=attachment)

    edits = data.get("edits") or []
    if not edits:
        return {**data, "notes": []}
    try:
        notes = apply_edits(path, ftype, edits)
    except EditError as exc:
        raise api_client.ApiError(str(exc), "edit_failed")
    return {**data, "notes": notes}
