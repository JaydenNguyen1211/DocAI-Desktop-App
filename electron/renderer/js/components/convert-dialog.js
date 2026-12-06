// Mirrors docai/app/ui/modals.py's ConvertDialog ("Chuyển đổi định dạng"):
// pick a target format for the open file (list owned by Python's
// app.constants.CONVERT_TARGETS, fetched via rpc `convert.targets`), and for
// image sources optionally add more images to merge into one multi-page
// PDF/Word file. The conversion itself is rpc `convert.run` (Python's
// modules.common.converters.convert_file) — there's no real percentage for
// COM/AI-based conversion, so progress is an indeterminate bar, same as Qt.
//
// Shell is the design's `.scrim` + `.dlg` modal (components/modal.js's
// createModalShell + css/components/modal.css).
//
// createConvertDialog({ onConverted }) -> { el, open(path, fileType) }
//   onConverted({ path, name, isDir, imageCount }) — conversion succeeded.
function createConvertDialog({ onConverted } = {}) {
  const S = window.DOCAI_STRINGS.Convert;
  const C = window.DOCAI_CONSTANTS;
  const log = window.docaiLog;
  log.debug('createConvertDialog()');

  const shell = createModalShell({
    name: 'convertDialog',
    className: 'convert',
    title: S.TITLE,
    closeLabel: S.CLOSE,
    onDismiss: () => close(),
  });
  const { el, dlg, closeBtn } = shell;

  // ── Source file ─────────────────────────────────────────────────────────
  const source = document.createElement('div');
  source.className = 'convert-source';
  const srcBadge = document.createElement('span');
  srcBadge.className = 'convert-badge';
  const srcName = document.createElement('span');
  srcName.className = 'convert-name';
  source.append(srcBadge, srcName);

  // ── Target format ───────────────────────────────────────────────────────
  const fld = document.createElement('label');
  fld.className = 'fld';
  const fldLabel = document.createElement('span');
  fldLabel.className = 'fld-label';
  fldLabel.textContent = S.TARGET_FORMAT_LABEL;
  const selWrap = document.createElement('div');
  selWrap.className = 'inp convert-select';
  const select = document.createElement('select');
  selWrap.appendChild(select);
  fld.append(fldLabel, selWrap);

  // ── Extra images (image sources only) ───────────────────────────────────
  const extraRow = document.createElement('div');
  extraRow.className = 'convert-extra';
  const extraLbl = document.createElement('span');
  extraLbl.className = 'convert-extra-lbl';
  const extraBtn = document.createElement('button');
  extraBtn.type = 'button';
  extraBtn.className = 'btn';
  extraBtn.textContent = S.ADD_EXTRA_IMAGE;
  extraBtn.addEventListener('click', pickExtraImages);
  extraRow.append(extraLbl, extraBtn);

  // ── Status + indeterminate progress ─────────────────────────────────────
  const status = document.createElement('div');
  status.className = 'convert-status';
  status.hidden = true;
  const progress = document.createElement('div');
  progress.className = 'convert-progress';
  progress.hidden = true;
  progress.innerHTML = '<span></span>';

  // ── Footer ──────────────────────────────────────────────────────────────
  const acts = document.createElement('div');
  acts.className = 'acts2';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = S.CANCEL;
  cancelBtn.addEventListener('click', () => close());
  const convertBtn = document.createElement('button');
  convertBtn.type = 'button';
  convertBtn.className = 'btn pri';
  convertBtn.textContent = S.CONVERT;
  convertBtn.addEventListener('click', start);
  acts.append(cancelBtn, convertBtn);

  dlg.append(source, fld, extraRow, status, progress, acts);

  let srcPath = null;
  let srcType = null;
  let extraPaths = [];
  let busy = false;

  function updateExtraLabel() {
    log.debug('convertDialog.updateExtraLabel()', { count: extraPaths.length });
    extraLbl.textContent = extraPaths.length === 0
      ? S.NO_EXTRA_IMAGES
      : S.extraImagesAdded(extraPaths.length);
  }

  function setBusy(value) {
    log.debug('convertDialog.setBusy()', { value });
    busy = value;
    convertBtn.disabled = value;
    cancelBtn.disabled = value;
    closeBtn.disabled = value;
    select.disabled = value;
    extraBtn.disabled = value;
    progress.hidden = !value;
  }

  function showStatus(text, isError = false) {
    log.debug('convertDialog.showStatus()', { isError, empty: !text });
    status.hidden = !text;
    status.textContent = text || '';
    status.classList.toggle('err', isError);
  }

  async function open(path, fileType) {
    log.debug('convertDialog.open()', { fileType });
    srcPath = path;
    srcType = fileType || C.DEFAULT_FILE_TYPE;
    extraPaths = [];
    setBusy(false);
    showStatus('');
    srcBadge.textContent = C.FILE_BADGE[srcType] || srcType.toUpperCase();
    srcBadge.dataset.doctype = srcType;
    srcName.textContent = C.baseName(path);
    extraRow.hidden = srcType !== C.FILE_TYPES.IMAGE;
    updateExtraLabel();
    select.textContent = '';
    convertBtn.disabled = true;

    shell.show();
    select.focus();

    try {
      const { targets } = await window.docaiApi.convertTargets(srcType);
      targets.forEach(({ label }) => {
        const opt = document.createElement('option');
        opt.value = label;
        opt.textContent = label;
        select.appendChild(opt);
      });
      convertBtn.disabled = targets.length === 0;
    } catch (err) {
      log.error('convertDialog.open: convert.targets failed', { message: err.message });
      showStatus(S.error(err.message), true);
    }
  }

  async function pickExtraImages() {
    log.debug('convertDialog.pickExtraImages()');
    let picked;
    try {
      picked = await window.docai.openFiles({ filters: C.CONVERT_EXTRA_IMAGE_FILTERS });
    } catch (err) {
      log.error('convertDialog.pickExtraImages: openFiles failed', { message: err.message });
      return;
    }
    log.debug('convertDialog.pickExtraImages: picked', { count: (picked || []).length });
    const already = new Set([srcPath, ...extraPaths]);
    (picked || []).forEach((p) => {
      if (!already.has(p)) {
        extraPaths.push(p);
        already.add(p);
      }
    });
    updateExtraLabel();
  }

  async function start() {
    if (busy || !select.value) return;
    const target = select.value;
    log.info('convertDialog.start()', { fileType: srcType, target, extraCount: extraPaths.length });
    setBusy(true);
    showStatus(S.CONVERTING);
    try {
      const result = await window.docaiApi.convertRun({
        path: srcPath, fileType: srcType, target, extraPaths,
      });
      log.info('convertDialog: conversion done', { isDir: result.isDir });
      setBusy(false);
      shell.hide();
      if (onConverted) onConverted(result);
    } catch (err) {
      log.error('convertDialog: convert.run failed', { message: err.message });
      setBusy(false);
      showStatus(S.error(err.message), true);
    }
  }

  function close() {
    // Like the Qt dialog, Cancel/✕ are disabled while a conversion runs —
    // the rpc call can't be aborted midway.
    if (!shell.isOpen() || busy) return;
    log.debug('convertDialog.close()');
    shell.hide();
  }

  return { el, open, close };
}
