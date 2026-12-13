import fs from 'node:fs';
import { init } from '@embedpdf/pdfium';
import type { PdfiumModule as Pdf2DocxPdfiumModule } from '@genoffice/pdf2docx';

/**
 * Phase 5 (restarted) Round 6 — lazily-initialized, cached PDFium WASM
 * module, the one real missing piece `pdf2docx`'s own doc comment names:
 * "the caller owns wasm setup — initialize @embedpdf/pdfium (`init({
 * wasmBinary })` ...) and pass the module in; nothing here touches
 * Electron or the filesystem." `FileService.readContent()`'s `pdf` branch
 * is that caller.
 *
 * `@embedpdf/pdfium` is deliberately kept `external` in
 * `vite.main.config.ts` (same reasoning already applied to `better-
 * sqlite3`): its real ESM build (`dist/index.js`) evaluates a top-level
 * `import.meta.url` on load (for its own auto-locate-the-wasm-by-URL
 * fallback, which this module never exercises since it always supplies
 * `wasmBinary` explicitly) — letting Rolldown bundle that into a CJS
 * output risks a broken/empty `import.meta.url` shim for code this app
 * never actually calls. Marking it external means the final `main.cjs`
 * emits a literal `require('@embedpdf/pdfium')`, which Node resolves via
 * the package's own `"require"` export condition (`dist/index.cjs`, a
 * genuine, unmodified CommonJS build) — safe, and the same `require()`
 * -of-an-external-native-ish-dependency shape `better-sqlite3` already
 * uses in this app. `forge.config.ts`'s packaging `ignore` allowlist keeps
 * `node_modules/@embedpdf/pdfium/**` (alongside `better-sqlite3`) so
 * `require.resolve('@embedpdf/pdfium/pdfium.wasm')` below finds the real
 * `.wasm` binary in a packaged build too, not only in this dev checkout —
 * a plain data file, not a native `.node` addon, so no `asar.unpack` entry
 * is needed for it (Node reads a regular file's bytes out of an asar
 * archive transparently via `fs.readFileSync`).
 *
 * The runtime object `init()` resolves to genuinely has every `_FPDF_*`
 * export pdf2docx's own `PdfiumModule` interface (`extract/pdfium.ts`)
 * expects — Emscripten's own glue code binds each WASM-exported C function
 * onto the returned module object at load time — but `@embedpdf/pdfium`'s
 * *published* ambient types (`PdfiumModule extends EmscriptenModule {}`)
 * don't statically declare those app-specific exports (impossible for a
 * generic ambient type to know an app's own export list), so the cast
 * below is a disclosed, deliberate "the real object is wider than its own
 * package's stated type" cast, not a guess at behavior.
 */
let cachedModule: Promise<Pdf2DocxPdfiumModule> | null = null;

function resolveWasmPath(): string {
  if (process.env.MAZENTAS_PDFIUM_WASM_PATH) return process.env.MAZENTAS_PDFIUM_WASM_PATH;
  return require.resolve('@embedpdf/pdfium/pdfium.wasm');
}

export function getPdfiumModule(): Promise<Pdf2DocxPdfiumModule> {
  if (!cachedModule) {
    cachedModule = (async () => {
      const fileBuf = fs.readFileSync(resolveWasmPath());
      // `init()`'s own ambient type (`@types/emscripten`) wants a real
      // `ArrayBuffer`, not a `Buffer`/`Uint8Array` view — `Buffer`s from
      // `readFileSync` can share a larger underlying pool `ArrayBuffer`
      // than their own `byteLength`, so this slices out exactly this
      // file's own bytes rather than handing over a buffer that may carry
      // unrelated trailing data past `byteLength`.
      const wasmBinary = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.byteLength) as ArrayBuffer;
      const wrapped = await init({ wasmBinary });
      const pdfium = wrapped.pdfium as unknown as Pdf2DocxPdfiumModule & { _PDFiumExt_Init(): void };
      // `init({ wasmBinary })` alone only instantiates the WASM module —
      // it does not itself call PDFium's own one-time library-init export.
      // Skipping this made `_FPDF_LoadMemDocument` appear to succeed (it
      // returned a truthy handle, so `withPdfDocument`'s own null-check
      // never caught anything) but crashed the WASM runtime with a raw
      // "memory access out of bounds" deep inside `_FPDF_LoadPage` on
      // *every* PDF tried (a hand-built minimal one and a real downloaded
      // one alike) — confirmed by reproducing it, not assumed; fixed by
      // calling PDFium's own required init export, exactly as `pdf2docx`'s
      // own top-of-file doc comment says the caller must ("`init({
      // wasmBinary })` + `_PDFiumExt_Init()`").
      pdfium._PDFiumExt_Init();
      return pdfium;
    })();
  }
  return cachedModule;
}
