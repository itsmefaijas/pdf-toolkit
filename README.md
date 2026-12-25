# PDF Toolkit

Everyday PDF jobs without uploading anything: merge files, pick, reorder, rotate or delete pages, split into parts, and turn phone photos of receipts or documents into one PDF. Everything runs in your browser with [pdf-lib](https://pdf-lib.js.org).

**Live demo:** https://itsmefaijas.github.io/pdf-toolkit/

## Tools

- **Merge:** add PDFs, put them in order, download one file
- **Organise pages:** keep a range (`1-3, 5, 8-`), reverse, rotate, move or delete single pages
- **Split:** every N pages or by ranges (`1-3; 4-10`), downloaded as a ZIP
- **Photos to PDF:** JPG/PNG to A4, Letter or photo-sized pages with margins, landscape pages for wide photos

## Use the functions

```js
const PdfTool = require('./tool.js');
PdfTool.parseRanges('1-3, 5', 10);           // [0, 1, 2, 4]
const merged = await PdfTool.merge([{ bytes: a }, { bytes: b, pages: [0] }]);
```

## Run locally

Open `index.html`. Tests: `node --test` (they build real PDFs).

## Credits

`vendor/pdf-lib.min.js` is pdf-lib 1.17.1, MIT licence (see `vendor/pdf-lib-LICENSE.md`).

## License

MIT © Faijas Thacharakkal
