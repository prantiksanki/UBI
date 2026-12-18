// Reads a ZIP of documents safely: bounded entry count and size, no paths used on disk.
const { unzipSync } = require('fflate');
const config = require('../config');

const MAX_ENTRIES = 300;
const MAX_TOTAL_BYTES = 250 * 1024 * 1024;
const WANTED = /\.(pdf|png|jpe?g)$/i;

const isZip = (buf) => buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 3 || buf[2] === 5);

// Returns the usable files and a reason for every entry that was left out.
function expand(buffer) {
  const skipped = [];
  const keep = [];
  let total = 0;
  let seen = 0;
  let raw;
  try {
    raw = unzipSync(new Uint8Array(buffer), {
      filter(entry) {
        if (entry.name.endsWith('/')) return false;
        const parts = entry.name.split('/');
        const base = parts.at(-1);
        // Mac metadata and hidden files are not documents.
        if (parts[0] === '__MACOSX' || base.startsWith('.')) return false;
        seen++;
        if (seen > MAX_ENTRIES) {
          skipped.push({ path: entry.name, reason: `The ZIP has more than ${MAX_ENTRIES} files` });
          return false;
        }
        if (!WANTED.test(base)) {
          skipped.push({ path: entry.name, reason: 'Not a PDF, PNG or JPEG' });
          return false;
        }
        if (entry.originalSize > config.limits.fileBytes) {
          skipped.push({ path: entry.name, reason: `Larger than ${config.limits.fileBytes / 1024 / 1024} MB` });
          return false;
        }
        total += entry.originalSize;
        if (total > MAX_TOTAL_BYTES) {
          skipped.push({ path: entry.name, reason: 'The ZIP is too large when unpacked' });
          return false;
        }
        return true;
      },
    });
  } catch {
    return { files: [], skipped: [{ path: '', reason: 'The ZIP could not be read. Is it damaged or password protected?' }] };
  }
  for (const [path, bytes] of Object.entries(raw)) {
    // The size in a ZIP header can be wrong, so the real size is checked again.
    if (bytes.length > config.limits.fileBytes) skipped.push({ path, reason: `Larger than ${config.limits.fileBytes / 1024 / 1024} MB` });
    else keep.push({ path, buffer: Buffer.from(bytes) });
  }
  return { files: keep, skipped };
}

module.exports = { isZip, expand };
