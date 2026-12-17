// Chooses a method per page: the PDF text layer when the page is plain text,
// Sarvam OCR for scans and for pages that mix text with images (stamps, handwriting).
const sarvam = require('./sarvam');
const { readPdf, selectPages } = require('./pdf');
const { structure } = require('./invoice');
const { PermanentError } = require('./errors');

const needsKey = () => new PermanentError('This file needs OCR, but SARVAM_API_KEY is not configured');

async function transcribe(bytes, mime) {
  if (mime !== 'application/pdf') {
    if (!sarvam.available()) throw needsKey();
    const [lines] = await sarvam.parse(bytes, mime);
    return [{ method: 'ocr', lines }];
  }
  const scan = [];
  const pages = (await readPdf(bytes)).map((page, i) => {
    const hasText = page.lines.reduce((n, l) => n + l.text.length, 0) >= 20;
    if (page.hasImage && sarvam.available()) scan.push({ index: i, hasText });
    else if (page.hasImage && !hasText) throw needsKey();
    return { method: 'text', lines: page.lines, unreadImages: page.hasImage };
  });

  // Only the pages that need OCR are sent, at most 20 to a job.
  for (let start = 0; start < scan.length; start += sarvam.MAX_PAGES_PER_JOB) {
    const batch = scan.slice(start, start + sarvam.MAX_PAGES_PER_JOB);
    const file = await selectPages(bytes, batch.map((p) => p.index + 1));
    const read = await sarvam.parse(file, 'application/pdf', batch.length);
    batch.forEach(({ index, hasText }, k) => {
      pages[index] = { method: hasText ? 'text+ocr' : 'ocr', lines: read[k] };
    });
  }
  return pages;
}

async function extract({ bytes, mime }) {
  const pages = await transcribe(bytes, mime);
  if (!pages.some((p) => p.lines.length)) throw new PermanentError('No readable text was found in this file');
  const extraction = await structure(pages);
  pages.forEach((p, i) => {
    const flag = (message, source = { page: i + 1 }) => extraction.warnings.push({ type: 'review', message, source });
    if (p.unreadImages) flag('Images on this page were not read (no OCR key configured)');
    if (!p.lines.length) flag('No text was found on this page');
    for (const l of p.lines.filter((x) => x.unclear || x.handwritten)) {
      flag(`${l.unclear ? 'Unclear' : 'Handwritten'} region: "${l.text}"`, { page: i + 1, anchor: l.text, bbox: l.bbox });
    }
  });
  return { pages, extraction };
}

module.exports = { extract };
