// Splits pages into line / clause sized passages, each remembering its section.
const CLAUSE = /^(\d+(\.\d+)*[.)]?\s+\S|\([a-z0-9]{1,3}\)\s)/i;

function isHeading(text) {
  if (text.length > 80 || text.includes(' | ') || /[.;,:]$/.test(text)) return false;
  if (/^(section|clause|schedule|annex(ure)?|appendix|part|article)\b/i.test(text)) return true;
  if (/^\d+(\.\d+)*\.?\s+[A-Z]/.test(text)) return text.split(' ').length <= 9;
  return /[A-Z]{3}/.test(text) && text === text.toUpperCase();
}

function chunkPages(pages) {
  const chunks = [];
  let heading = '';
  let tableHeader = '';
  pages.forEach((page, index) => {
    let buffer = [];
    const push = (text, head = heading) => chunks.push({ seq: chunks.length, page: index + 1, heading: head, text });
    const flush = () => {
      if (buffer.length) push(buffer.join(' '));
      buffer = [];
    };
    for (const { text } of page.lines) {
      if (text.includes(' | ')) {
        flush();
        if (/desc|item|particular|qty|amount|gstin|name/i.test(text) && !/\d/.test(text)) tableHeader = text;
        push(text, tableHeader && tableHeader !== text ? `${heading} ${tableHeader}`.trim() : heading);
      } else if (isHeading(text)) {
        flush();
        heading = text;
        tableHeader = '';
        push(text);
      } else {
        if (CLAUSE.test(text)) flush();
        buffer.push(text);
        if (/[.;:]$/.test(text) || buffer.join(' ').length > 500) flush();
      }
    }
    flush();
  });
  return chunks;
}

module.exports = { chunkPages, isHeading };
