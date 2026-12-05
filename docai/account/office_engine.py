"""Detect which Office engine is available on this machine (Word COM, Office
for Mac, or LibreOffice) so document conversion knows which backend to use.

Pure environment detection (Windows registry / COM / soffice lookup) — no UI.
Used to live inside ``docai/app/ui/splash.py`` (the login window ran this via
a ``QTimer`` right after it opened); now it's called once over RPC from the
Electron splash screen (see ``docai/rpc_server.py``'s ``account.detectOfficeEngine``)
and the result is persisted the same way.
"""
from __future__ import annotations

import sys

from .config import load_config, save_config

from ..logging_config import get_logger, log_call
from ..strings import Splash as S

logger = get_logger(__name__)


@log_call
def detect_ms_word() -> bool:
    """Check whether Word COM is registered on this machine (reads the
    registry, only meaningful on Windows)."""
    try:
        import winreg
        winreg.CloseKey(winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, "Word.Application"))
        return True
    except (OSError, ImportError):
        return False


@log_call
def detect_office_engine() -> tuple[str, str]:
    """Detect the right Office engine for the current platform.

    Returns (engine_key, status_message).
    engine_key: "word_com" | "word_mac" | "libreoffice" | "none"
    """
    if sys.platform == "win32":
        if detect_ms_word():
            return "word_com", S.WORD_FOUND
        from ..modules.common._soffice import _find_soffice
        try:
            _find_soffice()
            return "libreoffice", S.WORD_NOT_FOUND_LIBREOFFICE
        except Exception:
            return "none", S.WORD_NOT_FOUND_NONE

    if sys.platform == "darwin":
        from ..modules.common._msoffice_mac import is_available
        from ..modules.common._soffice import _find_soffice, SofficeError
        if is_available("word"):
            return "word_mac", S.OFFICE_MAC_FOUND
        try:
            _find_soffice()
            return "libreoffice", S.OFFICE_MAC_NOT_FOUND_LIBREOFFICE
        except SofficeError:
            return "none", S.OFFICE_MAC_NOT_FOUND_NONE

    # Linux
    from ..modules.common._soffice import _find_soffice, SofficeError
    try:
        _find_soffice()
        return "libreoffice", S.LIBREOFFICE_LINUX
    except SofficeError:
        return "none", S.LIBREOFFICE_LINUX_NOT_FOUND


@log_call
def detect_and_save() -> str:
    """Detect the Office engine, persist it into config.json's
    "office_engine" key, and return the status message for display
    (mirrors ``docai/app/ui/splash.py``'s ``SplashWindow._check_word``)."""
    engine, msg = detect_office_engine()
    cfg = load_config()
    cfg["office_engine"] = engine
    save_config(cfg)
    return msg
