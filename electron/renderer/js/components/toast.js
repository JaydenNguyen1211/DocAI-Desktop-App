// Mirrors docai/app/ui/toast.py's CacheToast: a small banner reporting
// prompt-caching token counts after each Claude API call, floating at the
// bottom-right of the window and auto-hiding after a few seconds.
//
// Unlike the Qt version, there's no manual reposition()-on-resize dance —
// `position: fixed` in toast.css already keeps it pinned to the window's
// corner regardless of layout changes.
function createCacheToast() {
  const S = window.DOCAI_STRINGS;
  const log = window.docaiLog;
  log.debug('createCacheToast()');

  const el = document.createElement('div');
  el.className = 'cache-toast hidden';

  let hideTimer = null;

  function showUsage(usage) {
    if (!usage) return;
    const read = Number(usage.cache_read_input_tokens) || 0;
    const created = Number(usage.cache_creation_input_tokens) || 0;
    const fresh = Number(usage.input_tokens) || 0;

    let variant;
    let headline;
    if (read) {
      variant = 'hit';
      headline = S.Toast.CACHE_HIT;
    } else if (created) {
      variant = 'new';
      headline = S.Toast.CACHE_NEW;
    } else {
      variant = 'none';
      headline = S.Toast.CACHE_NONE;
    }
    log.debug('cacheToast.showUsage()', { variant, read, created, fresh });

    el.className = `cache-toast ${variant}`;
    el.textContent = S.Toast.usage(headline, read, created, fresh);

    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, window.DOCAI_CONSTANTS.TOAST_AUTO_HIDE_MS);
  }

  return { el, showUsage };
}
