# KaTeX (vendored)

KaTeX, version **0.16.47** (`katex`, MIT, see `LICENSE`). It draws the maths on the flashcards (`flashcardsUi.js` section of `index.html`) and is only loaded when a card is first shown.

Copied unchanged from the npm package `katex@0.16.47`: `dist/katex.min.js`, `dist/katex.min.css` and the `.woff2` files of `dist/fonts/`. The style sheet also names `.woff` and `.ttf`
files for very old browsers; those are left out, because every browser that runs this site takes the first one listed, `.woff2`.

To update: `npm pack katex@<version>` in an empty folder, copy the same files into a **new folder named `vendor/katex-<version>/`**, change the version above, and point the two paths in `KATEX`
at it. The version is in the folder name on purpose: the service worker keeps everything under `vendor/` after its first use and never asks again. Delete the old folder, then run
`node tests/flashcards.test.mjs`, which draws every card with it.
