// "Save file" for output files still in staging (temporary) form — called
// after a `doc_set.process_document_set()` result (merge / extract & merge
// mixed sources) lands in the chat as a file card. Replaces
// `docai/app/ui/save_output.py`'s `save_staged_file`: there's no dedicated
// design for this step, so it uses the OS's standard save-file dialog, same
// as the Python version did via QFileDialog.getSaveFileName.
//
// The file is only actually created at the location the user picks AFTER
// confirming here — the temporary staging file doesn't disappear on its
// own, it's just copied to the save location (via the `file.copy` rpc
// handler in `docai/rpc_server.py`).
window.docaiSaveOutput = {
  // Opens the save dialog pre-filled with `suggestedName` (or the staged
  // file's own name), then copies the staged file to wherever the user
  // picked. Returns the saved path, or null if the user canceled / the copy
  // failed (mirrors the Python version's `-> str | None`).
  async saveStagedFile({ stagedPath, suggestedName } = {}) {
    const log = window.docaiLog;
    const S = window.DOCAI_STRINGS.SaveOutput;
    log.debug('docaiSaveOutput.saveStagedFile()', { stagedPath });

    const ext = window.DOCAI_CONSTANTS.extOf(stagedPath);
    const defaultName = suggestedName || window.DOCAI_CONSTANTS.baseName(stagedPath);
    const filters = window.DOCAI_CONSTANTS.SAVE_DIALOG_FILTERS[ext]
      || window.DOCAI_CONSTANTS.SAVE_DIALOG_FILTER_ALL;

    const outPath = await window.docai.saveFile({
      title: S.DIALOG_TITLE,
      defaultPath: defaultName,
      filters,
    });
    if (!outPath) {
      log.debug('saveStagedFile: dialog canceled');
      return null;
    }

    try {
      await window.docaiApi.fileCopy(stagedPath, outPath);
    } catch (err) {
      log.error('saveStagedFile: file.copy failed', { message: err.message });
      return null;
    }
    log.info('saveStagedFile: saved', { outPath });
    return outPath;
  },
};
