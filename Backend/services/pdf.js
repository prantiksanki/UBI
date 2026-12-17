// Text layer of a PDF as lines in reading order, with boxes (0..1, origin top-left).
const { PDFDocument } = require('pdf-lib');
const config = require('../config');
const { PermanentError } = require('./errors');

const round = (n) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;

// Groups text items into rows; a wide gap inside a row becomes a " | " cell break.
function toLines(items, width, height) {
  const rows = [];
  for (const it of [...items].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - it.y) <= it.h * 0.5) row.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }
  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x);
    let text = '';
    let end = null;
    for (const it of row.items) {
      const gap = end === null ? 0 : it.x - end;
      if (gap > it.h * 1.2) text += ' | ';
      else if (gap > it.h * 0.15 && !text.endsWith(' ')) text += ' ';
      text += it.str;
      end = it.x + it.w;
    }
    const x0 = row.items[0].x;
    const h = Math.max(...row.items.map((i) => i.h));
    return {
      text: text.replace(/\s+/g, ' ').trim(),
      bbox: [round(x0 / width), round((row.y - h) / height), round(end / width), round((row.y + h * 0.2) / height)],
    };
  }).filter((l) => l.text);
}

// Two columns of prose are read left then right. Tables (short cells) stay row by row.
function inReadingOrder(items, width, height) {
  const mid = width / 2;
  const left = items.filter((i) => i.x + i.w <= mid + 2);
  const right = items.filter((i) => i.x >= mid - 2);
  const prose = (side) => side.length >= 8 && side.reduce((n, i) => n + i.str.length, 0) / side.length > 30;
  if (left.length + right.length === items.length && prose(left) && prose(right)) {
    return [...toLines(left, width, height), ...toLines(right, width, height)];
  }
  return toLines(items, width, height);
}

async function readPdf(bytes) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: Uint8Array.from(bytes), verbosity: 0 }).promise;
  } catch (e) {
    throw new PermanentError(e.name === 'PasswordException' ? 'The PDF is password protected' : 'The PDF is damaged and cannot be opened');
  }
  try {
    if (doc.numPages > config.limits.pdfPages) {
      throw new PermanentError(`The PDF has ${doc.numPages} pages; the limit is ${config.limits.pdfPages}`);
    }
    const images = new Set([pdfjs.OPS.paintImageXObject, pdfjs.OPS.paintInlineImageXObject, pdfjs.OPS.paintImageMaskXObject]);
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.filter((i) => i.str?.trim()).map((i) => {
        const [x, y] = viewport.convertToViewportPoint(i.transform[4], i.transform[5]);
        return { str: i.str, x, y, w: i.width, h: i.height || 10 };
      });
      const ops = await page.getOperatorList();
      pages.push({ lines: inReadingOrder(items, width, height), hasImage: ops.fnArray.some((f) => images.has(f)) });
    }
    return pages;
  } catch (e) {
    if (e.permanent) throw e;
    throw new PermanentError('The PDF is damaged and cannot be read');
  } finally {
    await doc.loadingTask.destroy();
  }
}

// A copy holding only the given pages, so OCR is not paid for the others.
async function selectPages(bytes, pageNumbers) {
  const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  for (const page of await out.copyPages(source, pageNumbers.map((n) => n - 1))) out.addPage(page);
  return Buffer.from(await out.save());
}

module.exports = { readPdf, selectPages };
