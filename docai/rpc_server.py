"""IPC entry point for the Electron UI — replaces the PySide6 event loop.

Protocol: newline-delimited JSON on stdio (one JSON object per line).

    Request:  {"id": "...", "method": "namespace.action", "params": {...}}
    Response: {"id": "...", "result": ...}
           or {"id": "...", "error": {"message": "...", "code": "..."}}

Every request line read from stdin is dispatched to its own thread so a slow
call (e.g. `chat.send`, which can take up to five minutes) never blocks
reading/answering other requests that arrive while it's in flight. stdout is
the only IPC channel, so nothing else may write to it — logging goes to the
rotating log files (see `logging_config.py`) and never to the console here.

Run as: ``python -m docai.rpc_server``
"""
from __future__ import annotations

import dataclasses
import enum
import json
import os
import shutil
import sys
import threading
import uuid
from pathlib import Path
from typing import Any, Callable

# Requests/responses carry Vietnamese text. On Windows, stdio otherwise
# defaults to the console codepage (cp1252), which can't encode it — a
# response containing e.g. "lỗi" would raise UnicodeEncodeError mid-write,
# crashing that request's thread before the response is sent and leaving
# the Electron side's promise for it pending forever. Must happen before
# anything reads/writes either stream.
for _stream in (sys.stdin, sys.stdout):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(encoding="utf-8")

from .logging_config import get_logger, setup_logging

# `setup_logging(console=False)` — this process's stdout is the IPC channel;
# a console log handler would interleave plain-text log lines into it and
# break every response's framing. Safe to call before any other import below
# raises (idempotent; subsequent calls elsewhere in this process are no-ops).
setup_logging(console=False)
logger = get_logger(__name__)

from .account import api_client, office_engine
from .account.api_client import ApiError
from .account.config import load_config, save_config
from .account.server_config import is_configured
from .app import controller, workflows
from .app.constants import CONVERT_EXT, CONVERT_TARGETS, FOLDER_EXT_MAP
from .modules.common.converters import convert_file
from .modules.common.folder_ops import (
    create_empty_file, delete_file_with_undo, rename_file, restore_file,
)
from .pipeline.editing import EditError, apply_edits, check_editable, document_outline
from .modules.excel.render import excel_page_source
from .modules.image.render import image_page_source
from .modules.pdf.render import pdf_page_source
from .modules.pptx.render import ppt_page_source
from .modules.word.render import word_page_source

Handler = Callable[[dict], Any]


# ── JSON serialization ───────────────────────────────────────────────────────

def _json_default(obj: Any) -> Any:
    if dataclasses.is_dataclass(obj) and not isinstance(obj, type):
        return dataclasses.asdict(obj)
    if isinstance(obj, enum.Enum):
        return obj.value
    if isinstance(obj, Path):
        return str(obj)
    raise TypeError(f"Object of type {type(obj).__name__} is not JSON serializable")


def _error_envelope(exc: Exception) -> dict:
    if isinstance(exc, ApiError):
        return {"message": exc.message, "code": exc.code or exc.__class__.__name__}
    if isinstance(exc, EditError):
        return {"message": str(exc), "code": "EDIT_ERROR"}
    return {"message": str(exc) or exc.__class__.__name__, "code": "INTERNAL_ERROR"}


# ── Preview sessions — a page source (LazyPdfSource/EagerPageSource) keeps
# on-disk PNG cache state between `preview.pagePath` calls, so it has to live
# somewhere between requests; keyed by an opaque id the renderer holds. ──────

_PREVIEW_FACTORIES: dict[str, Callable[[str], Any]] = {
    "word": word_page_source,
    "excel": excel_page_source,
    "pdf": pdf_page_source,
    "image": image_page_source,
    "ppt": ppt_page_source,
}
_preview_sessions: dict[str, Any] = {}
_preview_lock = threading.Lock()


def _h_preview_open(params: dict) -> dict:
    path = params["path"]
    file_type = params["fileType"]
    factory = _PREVIEW_FACTORIES.get(file_type)
    if factory is None:
        raise ValueError(f"No preview renderer for file type: {file_type}")
    source = factory(path)
    preview_id = uuid.uuid4().hex
    with _preview_lock:
        _preview_sessions[preview_id] = source
    return {"previewId": preview_id, "pageCount": source.page_count}


def _h_preview_page_path(params: dict) -> dict:
    with _preview_lock:
        source = _preview_sessions.get(params["previewId"])
    if source is None:
        raise ValueError(f"Unknown previewId: {params['previewId']}")
    return {"path": source.png_path(params["index"])}


def _h_preview_close(params: dict) -> None:
    with _preview_lock:
        source = _preview_sessions.pop(params["previewId"], None)
    if source is not None:
        source.close()


# ── Folder mode — recursively list supported files under a root, grouped by
# top-level subfolder. Replaces `app/ui/folder_scan.py`'s `FolderScanWorker`
# (a `QThread`): this request/response bridge has no channel for its
# per-file `progress` signal, so the renderer just shows an indeterminate
# "scanning" state for the one `folder.scan` call's duration instead of a
# live counter. ──────────────────────────────────────────────────────────────

def _h_folder_scan(params: dict) -> dict:
    root = Path(params["path"])
    try:
        all_paths: list[Path] = []
        for dirpath, dirnames, filenames in os.walk(root):
            # Skip DocAI's internal trash folder (see
            # `modules.common.folder_ops.delete_file_with_undo`) — a file
            # that was just "deleted" (undoable) shouldn't show up again as
            # if it were a real file.
            dirnames[:] = [d for d in dirnames if d != ".docai_trash"]
            all_paths.extend(Path(dirpath) / fn for fn in filenames)
    except OSError:
        logger.exception("Failed to walk folder tree at %s — reporting 0 files.", root)
        all_paths = []

    files: list[dict] = []
    counts: dict[str, int] = {}
    for path in all_paths:
        ext_type = FOLDER_EXT_MAP.get(path.suffix.lower())
        if ext_type is None:
            continue
        try:
            rel_parts = path.relative_to(root).parts
        except ValueError:
            rel_parts = (path.name,)
        group = rel_parts[0] if len(rel_parts) > 1 else ""
        files.append({"path": str(path), "name": path.name, "group": group, "extType": ext_type})
        counts[ext_type] = counts.get(ext_type, 0) + 1
    return {"files": files, "counts": counts}


# ── File save — copies a staged output file (see
# `modules.common.doc_set.process_document_set`'s temp staging folder) to the
# real location the user picked in the native save dialog. Replaces
# `app/ui/save_output.py`'s `save_staged_file`: the Electron side owns the
# native QFileDialog-equivalent (`native.saveFile`, already used elsewhere)
# and only calls this for the actual byte copy. ─────────────────────────────

def _h_file_copy(params: dict) -> dict:
    src = params["src"]
    dest = params["dest"]
    try:
        shutil.copyfile(src, dest)
    except OSError:
        logger.exception("Failed to copy file %s -> %s", src, dest)
        raise
    return {"path": dest}


# ── Convert format — replaces `app/ui/modals.py`'s `ConvertDialog` worker
# logic (`_target_ext` / `_is_searchable` / `_compute_out_path` + the
# `convert_file` call). The target list stays owned by
# `app.constants.CONVERT_TARGETS`/`CONVERT_EXT`; the renderer only picks one
# by label. ─────────────────────────────────────────────────────────────────

# Label of the image -> "PDF with a hidden OCR text layer" target
# (ConvertDialog._is_searchable).
_SEARCHABLE_PDF_LABEL = "PDF - có thể tìm kiếm (.pdf)"
_DEFAULT_CONVERT_TARGETS = ["PDF (.pdf)"]


def _h_convert_targets(params: dict) -> dict:
    logger.debug("convert.targets: fileType=%s", params["fileType"])
    labels = CONVERT_TARGETS.get(params["fileType"], _DEFAULT_CONVERT_TARGETS)
    return {"targets": [{"label": label, "ext": CONVERT_EXT[label]} for label in labels]}


def _convert_out_path(src: Path, file_type: str, target_ext: str) -> Path:
    logger.debug("_convert_out_path: %s (%s) -> %s", src.name, file_type, target_ext)
    # PDF -> images: a folder of PNG pages next to the source, not one file.
    if file_type == "pdf" and target_ext == ".png":
        return src.with_name(f"{src.stem}_anh")
    return src.with_suffix(target_ext)


def _h_convert_run(params: dict) -> dict:
    path = params["path"]
    file_type = params["fileType"]
    label = params["target"]
    if label not in CONVERT_EXT:
        raise ValueError(f"Unknown convert target: {label}")
    target_ext = CONVERT_EXT[label]
    out_path = _convert_out_path(Path(path), file_type, target_ext)
    logger.info("convert.run: %s (%s) -> %s", path, file_type, out_path)
    result = Path(convert_file(
        path, file_type, target_ext, str(out_path),
        params.get("extraPaths") or [], label == _SEARCHABLE_PDF_LABEL))
    is_dir = result.is_dir()
    return {
        "path": str(result),
        "name": result.name,
        "isDir": is_dir,
        "imageCount": len(list(result.glob("*.png"))) if is_dir else 0,
    }


# ── Method table ──────────────────────────────────────────────────────────────

_METHODS: dict[str, Handler] = {
    "system.ping": lambda params: "pong",

    "account.isLoggedIn": lambda params: api_client.is_logged_in(),
    "account.currentEmail": lambda params: api_client.current_email(),
    "account.login": lambda params: api_client.login(params["email"], params["password"]),
    "account.signup": lambda params: api_client.signup(params["email"], params["password"]),
    "account.me": lambda params: api_client.me(),
    "account.logout": lambda params: api_client.logout(),
    "account.updateBusiness": lambda params: api_client.update_business(params["business"]),
    "account.loadConfig": lambda params: load_config(),
    "account.saveConfig": lambda params: save_config(params["data"]),
    "account.isConfigured": lambda params: is_configured(),
    "account.detectOfficeEngine": lambda params: office_engine.detect_and_save(),

    "chat.send": lambda params: api_client.chat(
        params["message"], params.get("fileName", ""), params.get("fileType", ""),
        params.get("business"), params.get("history"), params.get("attachment"),
    ),
    "chat.buildAttachment": lambda params: controller.build_attachment(
        params["path"], params["fileType"]),

    "edit.checkEditable": lambda params: check_editable(params["path"], params.get("fileType")),
    "edit.documentOutline": lambda params: document_outline(params["path"], params.get("fileType")),
    "edit.requestEdit": lambda params: controller.request_edit(
        params["text"], params["path"], params["fileType"], params.get("history") or []),

    "preview.open": _h_preview_open,
    "preview.pagePath": _h_preview_page_path,
    "preview.close": _h_preview_close,

    "folder.scan": _h_folder_scan,

    "file.copy": _h_file_copy,

    "convert.targets": _h_convert_targets,
    "convert.run": _h_convert_run,

    # ── Chat flows formerly orchestrated by app/ui/main_window.py — see
    # `app/workflows.py` (thin adapters over docai/modules/*). ──────────────
    "chat.classifyIntent": lambda params: workflows.classify_chat_intent(
        params["text"], params.get("fileName"), params.get("fileType")),
    "chat.copyName": lambda params: workflows.copy_name_for(params["fileName"]),

    "file.info": lambda params: workflows.file_info(params["path"]),

    "pdf.pageTexts": lambda params: workflows.pdf_texts(params["path"]),
    "pdf.extractText": lambda params: workflows.extract_pdf_text_to(params["path"], params["dest"]),

    "folder.detectIntent": lambda params: workflows.detect_folder_intent(
        params["text"], params.get("folderPaths") or []),
    "folder.createFile": lambda params: create_empty_file(
        params["folder"], params["name"], params["fileType"]),
    "folder.deleteFile": lambda params: delete_file_with_undo(params["path"]),
    "folder.restoreFile": lambda params: restore_file(params["trashedPath"], params["originalPath"]),
    "folder.renameFile": lambda params: rename_file(params["path"], params["newName"]),

    "docset.resolve": lambda params: workflows.resolve_docset(
        params["text"], params.get("attached") or [], params.get("recentOutputs") or [],
        params.get("folderFiles") or []),
    "docset.run": lambda params: workflows.run_docset(
        params["paths"], params["text"], params.get("history") or []),

    "payroll.isRequest": lambda params: workflows.is_payroll_request(params["text"]),
    "payroll.run": lambda params: workflows.run_payroll(params["path"]),

    "create.detect": lambda params: workflows.detect_create(
        params["text"], bool(params.get("hasOpenFile")), params.get("plan"),
        params.get("quotaRemaining")),
    "create.defaultFolder": lambda params: workflows.default_save_folder(),
    "create.checkTarget": lambda params: workflows.check_new_doc_target(
        params["folder"], params["name"], params["fileType"]),
    "create.rememberFolder": lambda params: workflows.remember_save_folder(params["path"]),
    "create.generate": lambda params: workflows.generate_document(
        params["fileType"], params["text"], int(params.get("pageCount") or 0)),
    "create.savePartial": lambda params: workflows.save_partial_generation(
        params["fileType"], params.get("sections") or []),
    "create.moveGenerated": lambda params: workflows.move_generated(
        params["tmpPath"], params["finalPath"]),
}


# ── Request loop ──────────────────────────────────────────────────────────────

_stdout_lock = threading.Lock()


def _write_response(response: dict) -> None:
    line = json.dumps(response, default=_json_default, ensure_ascii=False)
    with _stdout_lock:
        sys.stdout.write(line + "\n")
        sys.stdout.flush()


def _handle_request(raw_line: str) -> None:
    try:
        request = json.loads(raw_line)
    except Exception:
        logger.exception("Malformed JSON on stdin: %r", raw_line)
        return

    req_id = request.get("id")
    method = request.get("method")
    params = request.get("params") or {}
    # Method + id only — params can carry passwords (`account.login`) or
    # whole chat histories, which must never reach the log files.
    logger.debug("RPC request %r (id=%s)", method, req_id)

    try:
        handler = _METHODS.get(method)
        if handler is None:
            raise ValueError(f"Unknown method: {method}")
        result = handler(params)
        _write_response({"id": req_id, "result": result})
    except Exception as exc:
        logger.exception("RPC method %r failed", method)
        _write_response({"id": req_id, "error": _error_envelope(exc)})


def run() -> None:
    logger.info("RPC server starting — Python %s, platform=%s",
                sys.version.split()[0], sys.platform)
    # Not daemon threads, and explicitly joined below: stdin closing (parent
    # shutting down) must not kill a request mid-flight and silently drop its
    # response — the parent process is expected to wait for this process to
    # exit on its own after it stops writing to stdin.
    in_flight: list[threading.Thread] = []
    for raw_line in sys.stdin:
        raw_line = raw_line.strip()
        if not raw_line:
            continue
        thread = threading.Thread(target=_handle_request, args=(raw_line,))
        in_flight.append(thread)
        thread.start()
    logger.info("stdin closed — waiting for %d in-flight request(s)", len(in_flight))
    for thread in in_flight:
        thread.join()
    logger.info("RPC server exiting")


if __name__ == "__main__":
    run()
