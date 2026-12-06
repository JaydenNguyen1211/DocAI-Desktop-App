"""Python entry point (`main.py` / `run_main.bat`).

The desktop UI is the Electron app (`electron/`, started with `npm start`);
it spawns `python -m docai.rpc_server` and talks to it over JSON-RPC on
stdio. The PySide6 UI (`docai/app/ui/`) that this module used to launch no
longer exists, so the only job left for the Python process is being that
backend — `main()` runs the same RPC loop.
"""
import sys

# Configure logging BEFORE ANYTHING ELSE — so we can log errors that happen
# while importing the remaining modules (e.g. missing library, bad config).
# `console=False`: stdout is the JSON-RPC channel, so log lines must go to
# the log files only (same as `rpc_server`'s own setup, which then no-ops).
from .logging_config import get_logger, setup_logging

setup_logging(console=False)
logger = get_logger(__name__)

from .app.constants import APP_NAME


def main():
    logger.info("Starting %s backend — Python %s, platform=%s",
                APP_NAME, sys.version.split()[0], sys.platform)
    from .rpc_server import run
    run()
