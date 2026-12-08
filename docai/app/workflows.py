"""Non-UI orchestration for the Electron frontend's chat flows.

Everything here used to live inside the PySide6 UI layer
(`app/ui/main_window.py`, `app/ui/doc_generation.py`'s `DocGenWorker`,
`app/ui/modals.py`'s `NewDocumentDialog._on_create`) mixed with widget code.
It's lifted out unchanged in behavior so `docai/rpc_server.py` can expose it
as JSON-RPC methods; every function returns plain JSON-serializable data
(dicts/lists/str), never a Qt object, and raises `ApiError` (or a subclass,
e.g. `FolderOpError`) for errors the renderer should show to the user.

Business logic proper stays in `docai/modules/*` — these are thin
adapters that pick the right module function and shape its result.
"""
from __future__ import annotations

import dataclasses
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Optional

from ..account import api_client
from ..account.api_client import ApiError
from ..account.config import load_config, save_config
from ..logging_config import get_logger, log_call
from ..modules.ai.chat import classify_intent, suggest_save_name
from ..modules.ai.generation import (
    build_creation_prompt, detect_create_intent, guess_page_count, suggest_file_name,
)
from ..modules.business.payroll import compute_payroll_file, detect_payroll_intent
from ..modules.common.creators import (
    SectionSpec, create_excel_from_text, create_pptx, create_word, parse_sections,
)
from ..modules.common.doc_set import process_document_set, resolve_input_files
from ..modules.common.extractors import extract_pdf, pdf_page_texts
from ..modules.common.folder_ops import detect_file_mgmt_intent
from ..strings import DocGeneration as S_Gen
from .constants import CREATE_EXT, DEBUG_UNLIMITED_QUOTA, STAGING_DIR_NAME

logger = get_logger(__name__)

# Same folder `modules.common.doc_set` / `modules.business.payroll` stage
# their not-yet-saved output files in (main_window.py's `_STAGING_DIR`).
_STAGING_DIR = Path(tempfile.gettempdir()) / STAGING_DIR_NAME / "staging"

# Default "Lưu vào" folder for new AI-generated documents when the user has
# never picked one (main_window.py's `_on_doc_type_confirmed`).
_DEFAULT_SAVE_SUBDIR = ("Documents", "DocAI")

# DocGenWorker's per-page pacing for the 7.4 progress checklist — now
# replayed by the renderer, reported here so the value lives in one place.
GEN_PAGE_PACE_MS = 220
_SHEET_RE = re.compile(r'^-{3}\s*Sheet:\s*(.+?)\s*-{3}\s*$', re.IGNORECASE | re.MULTILINE)


@log_call(log_result=False)  # business profile (tax id, address) — keep it out of the logs
def _business() -> dict:
    return load_config().get("business", {}) or {}


# ── Chat (no file / PDF open) ───────────────────────────────────────────────

@log_call
def classify_chat_intent(text: str, file_name: Optional[str], file_type: Optional[str]) -> dict:
    """`modules.ai.chat.classify_intent` — which (mock) result file card to
    show after the reply, and whether to ask about overwriting the open file."""
    artifact, is_edit = classify_intent(text, file_name, file_type)
    return {"artifact": artifact, "isEdit": is_edit}


@log_call
def copy_name_for(file_name: str) -> str:
    """Name of the "kept a copy" file card (OverwriteDialog's SAVE_COPY branch)."""
    return suggest_save_name(file_name)


# ── Files ───────────────────────────────────────────────────────────────────

@log_call
def is_staged_output(path: str) -> bool:
    """A result file from process_document_set()/payroll that still sits in
    the temp staging folder (clicking its card must "save as", not open)."""
    try:
        Path(path).resolve().relative_to(_STAGING_DIR.resolve())
        return True
    except (ValueError, OSError):
        return False


@log_call
def file_info(path: str) -> dict:
    p = Path(path)
    return {
        "isAbsolute": p.is_absolute(),
        "exists": p.exists(),
        "isFile": p.is_file(),
        "isDir": p.is_dir(),
        "isStaged": p.is_absolute() and is_staged_output(path),
    }


@log_call
def pdf_texts(path: str) -> list[str]:
    """Per-page text for the preview panel's keyword search."""
    return pdf_page_texts(path)


@log_call
def extract_pdf_text_to(path: str, dest: str) -> dict:
    """Preview panel's "Trích xuất văn bản" (main_window.py's
    `_on_extract_text`) — local, no AI involved."""
    content = extract_pdf(path).claude_content
    try:
        Path(dest).write_text(content, encoding="utf-8")
    except OSError:
        logger.exception("Failed to write extracted text to %s", dest)
        raise
    return {"path": dest, "name": Path(dest).name}


# ── Folder mode ─────────────────────────────────────────────────────────────

@log_call
def detect_folder_intent(text: str, folder_paths: list[str]) -> Optional[dict]:
    intent = detect_file_mgmt_intent(text, folder_paths)
    return dataclasses.asdict(intent) if intent is not None else None


@log_call
def resolve_docset(text: str, attached: list[str], recent_outputs: list[str],
                   folder_files: list[str]) -> dict:
    """`doc_set.resolve_input_files`, dropping paths that no longer exist
    first (main_window.py's `_start_folder_task`)."""
    keep = lambda paths: [p for p in paths if Path(p).is_file()]  # noqa: E731
    result = resolve_input_files(text, keep(attached), keep(recent_outputs), keep(folder_files))
    return dataclasses.asdict(result)


@log_call
def run_docset(paths: list[str], text: str, history: list) -> dict:
    return dataclasses.asdict(process_document_set(paths, text, None, history, _business()))


# ── Payroll (Excel timesheet open) ──────────────────────────────────────────

@log_call
def is_payroll_request(text: str) -> bool:
    return detect_payroll_intent(text)


@log_call
def run_payroll(path: str) -> dict:
    result = compute_payroll_file(path)
    return {
        "outPath": result.out_path,
        "count": len(result.employees),
        "totalNet": result.total_net,
        "totalNldInsurance": result.total_nld_insurance,
        "totalDnCost": result.total_dn_cost,
        "ratesVersion": result.rates_version,
    }


# ── Create a new document via chat (7.1–7.6, EC1–EC6) ──────────────────────

@log_call
def detect_create(text: str, has_open_file: bool, plan: Optional[str],
                  quota_remaining: Optional[int]) -> dict:
    """`intent`: "word"/"excel"/"ppt"/"needs_type"/"ambiguous"/None.
    `quotaBlocked`: EC4 — out of AI actions on the Free plan (honors the
    `DEBUG_UNLIMITED_QUOTA` switch, same as main_window.py)."""
    intent = detect_create_intent(text, has_open_file=has_open_file)
    blocked = (not DEBUG_UNLIMITED_QUOTA and plan == "free" and quota_remaining == 0)
    return {
        "intent": intent,
        "quotaBlocked": blocked,
        "pageCount": guess_page_count(text),
        "suggestedName": suggest_file_name(text),
    }


@log_call
def default_save_folder() -> str:
    folder = load_config().get("default_save_folder") or str(Path.home().joinpath(*_DEFAULT_SAVE_SUBDIR))
    os.makedirs(folder, exist_ok=True)
    return folder


@log_call
def check_new_doc_target(folder: str, name: str, file_type: str) -> dict:
    """NewDocumentDialog._on_create's checks: EC2 (folder missing / not
    writable) and EC1 (a file with that name already exists)."""
    ext = CREATE_EXT.get(file_type, "")
    dir_ok = Path(folder).is_dir() and os.access(folder, os.W_OK)
    target = Path(folder) / f"{name}{ext}"
    return {
        "dirOk": dir_ok,
        "exists": dir_ok and target.exists(),
        "path": str(target),
        "renamePath": str(Path(folder) / f"{name} (1){ext}"),
        "renameName": f"{name} (1){ext}",
    }


@log_call
def remember_save_folder(final_path: str) -> None:
    cfg = load_config()
    cfg["default_save_folder"] = str(Path(final_path).parent)
    save_config(cfg)


@log_call
def generate_document(file_type: str, user_text: str, page_count: int) -> dict:
    """DocGenWorker.run, as one request: ask the AI (`/chat`) for the
    content, split it into pages/sheets, build the file in a temp location.

    Never raises for an expected failure — returns `{"ok": False, "message",
    "pagesDone", "partialSections"}` so the renderer can show the EC5 card
    (`partialSections` is non-empty only if content came back but building
    the file locally failed, so it can still be saved)."""
    business = _business()
    prompt = build_creation_prompt(file_type, user_text, page_count, business)
    try:
        data = api_client.chat(prompt, "", "", business, [])
    except ApiError as exc:
        logger.warning("Document generation chat call failed: %s (code=%s)", exc.message, exc.code)
        return {"ok": False, "message": exc.message, "pagesDone": 0, "partialSections": []}
    except Exception as exc:  # noqa: BLE001
        logger.exception("Document generation chat call failed unexpectedly")
        return {"ok": False, "message": S_Gen.UNKNOWN_ERROR.format(error=exc),
                "pagesDone": 0, "partialSections": []}

    raw_text = (data.get("text") or "").strip()
    if not raw_text:
        return {"ok": False, "message": S_Gen.NO_CONTENT, "pagesDone": 0, "partialSections": []}

    if file_type == "excel":
        names = [m.group(1).strip() for m in _SHEET_RE.finditer(raw_text)] or [S_Gen.DEFAULT_SHEET_NAME]
        sections = [SectionSpec(heading=name, body="") for name in names]
    else:
        sections = parse_sections(raw_text, page_count)
    if not sections:
        return {"ok": False, "message": S_Gen.NO_CONTENT, "pagesDone": 0, "partialSections": []}

    labels = [sec.heading for sec in sections]
    try:
        fd, tmp_path = tempfile.mkstemp(suffix=CREATE_EXT[file_type], prefix="docai_new_")
        os.close(fd)
        if file_type == "word":
            create_word(sections, tmp_path)
        elif file_type == "ppt":
            create_pptx(sections, tmp_path)
        else:
            create_excel_from_text(raw_text, tmp_path)
    except Exception as exc:  # noqa: BLE001 — generated content is still around
        logger.exception("Failed to build generated %s file locally", file_type)
        return {"ok": False, "message": S_Gen.BUILD_FAILED.format(error=exc),
                "pagesDone": len(sections), "sectionLabels": labels,
                "partialSections": [dataclasses.asdict(sec) for sec in sections]}

    return {
        "ok": True,
        "tmpPath": tmp_path,
        "sectionLabels": labels,
        "pacingMs": GEN_PAGE_PACE_MS,
        "quota_remaining": data.get("quota_remaining"),
        "plan": data.get("plan"),
        "usage": data.get("usage"),
    }


@log_call
def save_partial_generation(file_type: str, sections: list[dict]) -> str:
    """EC5 "Lưu N trang đã có" — Word/PowerPoint only (main_window.py's
    `_save_partial_generation`; the renderer handles the Excel refusal)."""
    builders = {"word": create_word, "ppt": create_pptx}
    if file_type not in builders:
        raise ValueError(f"Partial save not supported for file type: {file_type}")
    specs = [SectionSpec(heading=s.get("heading", ""), body=s.get("body", "")) for s in sections]
    fd, tmp_path = tempfile.mkstemp(suffix=CREATE_EXT[file_type], prefix="docai_partial_")
    os.close(fd)
    builders[file_type](specs, tmp_path)
    return tmp_path


@log_call
def move_generated(tmp_path: str, final_path: str) -> str:
    """7.6 — move the previewed temp file to the location the user chose."""
    Path(final_path).parent.mkdir(parents=True, exist_ok=True)
    shutil.move(tmp_path, final_path)
    return final_path
