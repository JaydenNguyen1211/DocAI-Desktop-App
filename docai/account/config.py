import json
import os
import shutil
from pathlib import Path

from ..logging_config import get_logger, log_call
from ..app.constants import STAGING_DIR_NAME

logger = get_logger(__name__)

_APPDATA = Path(os.environ.get("APPDATA", Path.home()))
CONFIG_PATH = _APPDATA / STAGING_DIR_NAME / "config.json"
# Pre-rename location — read once to migrate, never written to again.
_OLD_CONFIG_PATH = _APPDATA / "DocAI" / "config.json"


def _migrate_old_config_if_needed() -> None:
    """One-time copy from the pre-rename config location. Keeps the old file
    in place (no delete) so a rollback to the old build still finds its
    config; never overwrites a config.json that already exists at the new
    path."""
    try:
        if not CONFIG_PATH.exists() and _OLD_CONFIG_PATH.exists():
            CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(_OLD_CONFIG_PATH, CONFIG_PATH)
            logger.info("Migrated config from %s to %s", _OLD_CONFIG_PATH, CONFIG_PATH)
    except Exception:
        logger.exception("Failed to migrate old config from %s", _OLD_CONFIG_PATH)


@log_call(log_result=False)  # result contains the auth token — don't log it
def load_config() -> dict:
    _migrate_old_config_if_needed()
    try:
        if CONFIG_PATH.exists():
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except Exception:
        logger.exception("Failed to read/parse config file at %s", CONFIG_PATH)
    return {}


@log_call(log_args=False)  # `data` contains the auth token — don't log it
def save_config(data: dict):
    try:
        CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        CONFIG_PATH.write_text(json.dumps(data, indent=2), encoding="utf-8")
    except Exception:
        logger.exception("Failed to write config file at %s", CONFIG_PATH)
