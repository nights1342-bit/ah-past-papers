# PDF.js (vendored)

Mozilla's PDF.js, version **6.5.438** (`pdfjs-dist`, Apache-2.0, see `LICENSE`), the **legacy** build (it runs on older tablets and phones too).
It is used only by the page-by-page PDF reader in Notes (`pdfReader.js` section of `index.html`), and only loaded when a PDF is read that way.

Files, all copied unchanged from the npm package `pdfjs-dist@6.5.438`:

| Here | From the package |
| --- | --- |
| `pdf.min.mjs`, `pdf.worker.min.mjs` | `legacy/build/` |
| `wasm/jbig2.wasm`, `wasm/openjpeg.wasm`, `wasm/qcms_bg.wasm` and the `LICENSE_*` files | `wasm/` (scanned PDFs use JBIG2 and JPEG 2000 pictures and colour profiles) |
| `standard_fonts/` | `standard_fonts/` (the 14 standard PDF fonts, for PDFs that do not carry their own) |

Left out on purpose: source maps, the viewer UI, `cmaps/` (only for Chinese, Japanese and Korean PDFs without embedded fonts), and the script engine.

To update: `npm pack pdfjs-dist@<version>` in an empty folder, copy the same files into a **new folder named `vendor/pdfjs-<version>/`**, change the version above, and
point the four paths at the top of the `pdfReader.js` section of `index.html` (`PDF_LIBRARY`) at it. The version is in the folder name on purpose: the service worker
keeps everything under `vendor/` after its first use and never asks again, and the library and its worker must be the same version, so a changed library has to
arrive under a new address. Delete the old folder. Then run `node tests/pdfreader.test.mjs` (it checks the folder name, the README version and that every file is there)
and `node tests/browser/notes-ui.mjs`.
