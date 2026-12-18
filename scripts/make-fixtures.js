// Builds synthetic demo files and ZIPs for the take-home demo. Nothing here is real data.
//   node scripts/make-fixtures.js      ->  fixtures/ (folders, two ZIPs, a demo script)
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');

const backend = createRequire(path.join(__dirname, '..', 'Backend', 'package.json'));
const PDFDocument = backend('pdfkit');
const { zipSync } = backend('fflate');

const out = path.join(__dirname, '..', 'fixtures');
const money = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function write(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

// A PDF is built page by page; each page is a function that draws on the document.
function pdf(pages) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    pages.forEach((draw, i) => {
      if (i) doc.addPage();
      draw(doc, i + 1, pages.length);
    });
    doc.end();
  });
}

// ---------- invoices and a credit note ----------
const COLS = [40, 70, 300, 360, 440, 500];
function invoicePages({ seller, gstin, number, date, billTo, items, perPage = 9, creditNote = false, reportedTotal = null, note = '' }) {
  const subtotal = items.reduce((n, it) => n + it.qty * it.rate, 0);
  const tax = Math.round(subtotal * 0.18 * 100) / 100;
  const total = reportedTotal ?? Math.round((subtotal + tax) * 100) / 100;
  const chunks = [];
  for (let i = 0; i < items.length; i += perPage) chunks.push(items.slice(i, i + perPage));
  return chunks.map((rows, page) => (doc, n, count) => {
    doc.fontSize(15).text(seller, 40, 40);
    doc.fontSize(9).text(`GSTIN: ${gstin}`, 40, 60);
    doc.fontSize(13).text(creditNote ? 'CREDIT NOTE' : 'TAX INVOICE', 380, 40);
    doc.fontSize(10).text(`${creditNote ? 'Credit note' : 'Invoice'} No: ${number}`, 380, 60).text(`Date: ${date}`, 380, 74);
    doc.fontSize(10).text(`Bill To: ${billTo}`, 40, 100);
    if (creditNote) doc.text(`Against invoice: ${creditNote}`, 40, 114);
    doc.fontSize(9);
    ['No', 'Description', 'Qty', 'Rate', 'Amount'].forEach((h, c) => doc.text(h, COLS[c === 0 ? 0 : c], 150, { lineBreak: false }));
    rows.forEach((it, r) => {
      const y = 172 + r * 22;
      doc.text(String(page * perPage + r + 1), COLS[0], y, { lineBreak: false });
      doc.text(it.name, COLS[1], y, { lineBreak: false });
      doc.text(String(it.qty), COLS[2], y, { lineBreak: false });
      doc.text(money(it.rate), COLS[3], y, { lineBreak: false });
      doc.text(money(it.qty * it.rate), COLS[4] + 20, y, { lineBreak: false });
    });
    if (n < count) doc.fontSize(9).text('Continued on next page', 40, 700);
    else {
      const y = 172 + rows.length * 22 + 24;
      doc.fontSize(10);
      doc.text('Subtotal', 360, y, { lineBreak: false }).text(money(subtotal), 480, y, { lineBreak: false });
      doc.text('GST 18%', 360, y + 20, { lineBreak: false }).text(money(tax), 480, y + 20, { lineBreak: false });
      doc.fontSize(12).text('Grand Total', 360, y + 44, { lineBreak: false }).text(money(total), 480, y + 44, { lineBreak: false });
      if (note) doc.fontSize(9).text(note, 40, y + 90);
    }
    doc.fontSize(8).text(`Page ${n} of ${count}`, 40, 780);
  });
}

const steelJuniper = [
  ['Steel rod 12mm', 40, 118.5], ['Steel rod 16mm', 30, 162.0], ['Steel plate 5mm', 12, 940.0], ['Angle bar 40x40', 25, 215.75],
  ['Welding rods (box)', 18, 410.0], ['Safety shoes', 10, 1250.0], ['Hard hats', 20, 185.0], ['Cutting discs', 60, 42.5],
  ['Binding wire (kg)', 35, 74.0], ['Flat bar 25x6', 22, 188.0], ['Gloves (pair)', 50, 36.0], ['Paint, red oxide (L)', 16, 220.0],
].map(([name, qty, rate]) => ({ name, qty, rate }));

// ---------- scans: a browser draws them, then they are photographed (screenshot) ----------
function browser() {
  const found = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe']
    .find((p) => fs.existsSync(p));
  return found ?? null;
}
function scan(file, html, width, height) {
  const exe = browser();
  if (!exe) return console.log(`  skipped ${path.basename(file)}: no Edge or Chrome found to draw scans`);
  const page = path.join(path.dirname(file), '.scan.html');
  write(page, `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#cfcac0;width:${width}px;height:${height}px;overflow:hidden;font-family:Arial,sans-serif}
    .sheet{position:absolute;inset:26px 34px;background:#f4f1ea;padding:46px 52px;transform:rotate(-0.8deg);box-shadow:0 0 30px rgba(0,0,0,.35);filter:grayscale(1) contrast(1.08)}
    .noise{position:absolute;inset:0;opacity:.18;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
    table{width:100%;border-collapse:collapse;font-size:17px}th,td{padding:7px 6px;text-align:left;border-bottom:1px solid #777}
    .hand{font-family:'Ink Free','Segoe Script','Bradley Hand',cursive;color:#1b2a6b}
    .unclear{filter:blur(3.2px);display:inline-block}
  </style>${html}<div class="noise"></div>`);
  execFileSync(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--window-size=${width},${height}`, `--screenshot=${file}`, '--virtual-time-budget=3000', `file:///${page.replace(/\\/g, '/')}`], { stdio: 'ignore' });
  fs.unlinkSync(page);
}

const scannedInvoice = `<div class="sheet"><h2 style="margin:0">Northern Alloy Works</h2><div style="font-size:14px">GSTIN 06AAACN4455K1Z2 &nbsp;|&nbsp; Plot 14, Industrial Area</div>
  <h3>TAX INVOICE &nbsp; No: NAW-3087 &nbsp; Date: 03-12-2026</h3><p>Bill To: Juniper Transit</p>
  <table><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>
  <tr><td>Steel rod 12mm</td><td>20</td><td>121.00</td><td>2,420.00</td></tr>
  <tr><td>Steel rod 20mm</td><td>10</td><td>310.00</td><td>3,100.00</td></tr>
  <tr><td>Transport charges</td><td>1</td><td>650.00</td><td>650.00</td></tr>
  <tr><td></td><td></td><td><b>Grand Total</b></td><td><b>6,170.00</b></td></tr></table>
  <p class="hand" style="font-size:30px;margin-top:40px;transform:rotate(-3deg)">recd. 2 rods short ?? &nbsp; chk w/ <span class="unclear">Rav…</span></p>
  <p class="hand" style="font-size:24px">paid 05/12 - cheque no. 4<span class="unclear">7</span>201</p></div>`;

const handwrittenNote = (lines) => `<div class="sheet hand" style="font-size:34px;line-height:1.6;background:#f7f3df">${lines}</div>`;

async function main() {
  fs.rmSync(out, { recursive: true, force: true });
  const J = path.join(out, 'Northwind Accounting', 'Juniper Transit');
  const M = path.join(out, 'Northwind Accounting', 'Meridian Venue Works');
  const C = path.join(out, 'Harbor Ledger', 'Cedar Fulfilment');

  // --- Juniper Transit: the steel buyer ---
  const inv1001 = await pdf(invoicePages({ seller: 'Apex Steel Traders', gstin: '29ABCDE1234F1Z5', number: 'INV-1001', date: '12-11-2026', billTo: 'Juniper Transit', items: steelJuniper }));
  write(path.join(J, 'apex-steel-invoice-INV-1001.pdf'), inv1001);
  write(path.join(J, 'copy-of-apex-steel-invoice-INV-1001.pdf'), inv1001); // same bytes: a duplicate
  write(path.join(J, 'apex-steel-invoice-INV-1002-total-mismatch.pdf'), await pdf(invoicePages({
    seller: 'Apex Steel Traders', gstin: '29ABCDE1234F1Z5', number: 'INV-1002', date: '28-11-2026', billTo: 'Juniper Transit',
    items: steelJuniper.slice(0, 5), reportedTotal: 14500.0, note: 'The printed total does not match the lines above (on purpose).',
  })));
  write(path.join(J, 'apex-credit-note-CN-204.pdf'), await pdf(invoicePages({
    seller: 'Apex Steel Traders', gstin: '29ABCDE1234F1Z5', number: 'CN-204', date: '20-11-2026', billTo: 'Juniper Transit', creditNote: 'INV-1001',
    items: [{ name: 'Safety shoes returned (damaged)', qty: 2, rate: 1250.0 }, { name: 'Steel rod 12mm, short delivery', qty: 4, rate: 118.5 }],
  })));
  write(path.join(J, 'gst-registration-certificate.pdf'), await pdf([(doc) => {
    doc.fontSize(16).text('GOVERNMENT OF INDIA', { align: 'center' }).text('FORM GST REG-06  |  REGISTRATION CERTIFICATE', { align: 'center' });
    doc.moveDown().fontSize(11);
    [['Registration Number (GSTIN)', '29AABCJ7788L1ZK'], ['Legal Name', 'Juniper Transit Private Limited'], ['Trade Name', 'Juniper Transit'],
      ['Address of Principal Place of Business', '22 Ring Road, Bengaluru, Karnataka 560001'], ['Date of Liability', '01-04-2022'], ['Type of Registration', 'Regular'],
      ['Period of Validity', 'From 01-04-2022 To Not Applicable']].forEach(([k, v]) => doc.text(`${k}: ${v}`).moveDown(0.6));
    doc.moveDown().fontSize(9).text('This is a synthetic certificate created for a demonstration.');
  }]));
  scan(path.join(J, 'scanned-invoice-NAW-3087.png'), scannedInvoice, 900, 1100);
  scan(path.join(J, 'handwritten-delivery-note.png'), handwrittenNote(
    'Delivery note - 9 Dec<br>Received at gate 2:<br>12 bundles rebar (12mm)<br>3 bundles <span class="unclear">r e b a r</span> 16mm?<br>Driver: Mohan - truck KA 05 <span class="unclear">XX</span> 4412<br>signed: S. Rao'), 900, 800);

  // --- Meridian Venue Works: a different steel supplier and price ---
  write(path.join(M, 'borealis-metals-invoice-BM-5521.pdf'), await pdf(invoicePages({
    seller: 'Borealis Metals', gstin: '27AAECB9012M1Z8', number: 'BM-5521', date: '02-12-2026', billTo: 'Meridian Venue Works',
    items: [{ name: 'Steel rod 12mm', qty: 25, rate: 131.0 }, { name: 'Stage truss bolts', qty: 120, rate: 18.5 }, { name: 'Steel plate 8mm', qty: 6, rate: 1480.0 }],
  })));
  write(path.join(M, 'service-notice-warehouse-closure.pdf'), await pdf([(doc) => {
    doc.fontSize(16).text('NOTICE OF SCHEDULED MAINTENANCE');
    doc.moveDown().fontSize(11).text('Date of notice: 14-12-2026').text('To: Meridian Venue Works').moveDown()
      .text('Dock 3 and the cold room at the Meridian warehouse will be closed from 20 December to 22 December 2026 for compressor replacement. '
        + 'Deliveries booked for these dates will be moved to Dock 1. Please contact the facilities desk at least two working days before any affected delivery.')
      .moveDown().text('Facilities Office, synthetic notice for demonstration.');
  }]));
  const REG = Array.from({ length: 173 }, (_, i) => {
    const states = ['Karnataka', 'Maharashtra', 'Haryana', 'Tamil Nadu', 'Gujarat'];
    const status = i === 136 ? 'Cancelled' : 'Active';
    return [i + 1, i === 136 ? 'Coastal Freight Co' : `Vendor ${String(i + 1).padStart(3, '0')} Supplies`, `${10 + (i % 25)}AAACV${String(1000 + i).slice(-4)}A1Z${i % 9}`, states[i % 5], status];
  });
  const pages = [];
  for (let p = 0; p < Math.ceil(REG.length / 45); p++) {
    pages.push((doc, n, count) => {
      doc.fontSize(13).text('Vendor GST Register, Meridian Venue Works', 40, 36).fontSize(8);
      ['S.No', 'Vendor', 'GSTIN', 'State', 'Status'].forEach((h, c) => doc.text(h, [40, 80, 270, 400, 500][c], 64, { lineBreak: false }));
      REG.slice(p * 45, p * 45 + 45).forEach((row, r) => row.forEach((cell, c) => doc.text(String(cell), [40, 80, 270, 400, 500][c], 82 + r * 15.5, { lineBreak: false })));
      doc.text(`Page ${n} of ${count}`, 40, 775, { lineBreak: false });
    });
  }
  write(path.join(M, 'vendor-gst-register-173-rows.pdf'), await pdf(pages));
  scan(path.join(M, 'handwritten-site-note.png'), handwrittenNote(
    'Site visit 11/12<br>Stage frame ok.<br>Need 25 steel rods 12mm - ordered from Borealis<br>Budget: 3,<span class="unclear">2 8 0</span> approx.<br>- Asha'), 900, 700);

  // --- Cedar Fulfilment (the second firm): a long agreement, a retry demo and a damaged file ---
  const filler = [
    'The parties acknowledge that this agreement sets out the terms on which the Provider will store, handle and dispatch goods for the Customer.',
    'Each party shall appoint a named representative who is authorised to give and receive instructions under this agreement.',
    'Notices must be written and delivered to the address of the receiving party stated in the schedule, and are treated as received on the next working day.',
    'The Provider shall keep the premises clean, secure and insured, and shall allow reasonable inspection by the Customer on prior notice.',
    'Neither party may assign its rights without the written consent of the other, which shall not be unreasonably withheld.',
    'Confidential information shared under this agreement must be used only for performing it, and returned or deleted on request.',
    'Any change to this agreement must be recorded in writing and signed by both parties before it takes effect.',
  ];
  const clause = {
    3: ['4.1 General claims', 'Claims for ordinary shipments must be filed within 30 days of delivery.'],
    9: ['8.2 Payment', 'Invoices are payable within 45 days of the invoice date.'],
    17: ['12.4 Temperature-controlled cargo', 'A claim for a delayed temperature-controlled shipment must be filed within 48 hours of delivery.'],
    23: ['Amendment 2 to clause 12.4', 'With effect from 1 January 2027, the filing period in clause 12.4 for a delayed temperature-controlled shipment is extended to 72 hours.'],
  };
  const agreement = Array.from({ length: 24 }, (_, i) => (doc, n, count) => {
    const page = i + 1;
    doc.fontSize(9).fillColor('#555').text('MASTER SERVICE AGREEMENT  |  Cedar Fulfilment  |  synthetic demo document', 40, 30).fillColor('#000');
    if (page === 1) doc.fontSize(20).text('MASTER SERVICE AGREEMENT', 40, 80).fontSize(11).text('between Harbor Ledger Logistics Ltd (the Provider) and Cedar Fulfilment (the Customer)', 40, 112);
    doc.fontSize(13).text(`Part ${page}. ${['Definitions', 'Scope', 'Term', 'Services', 'Fees', 'Security', 'Records', 'Staffing', 'Insurance', 'Audit', 'Data', 'Cargo', 'Delivery', 'Disputes', 'Force majeure', 'Termination', 'Notices', 'Governing law', 'Schedules', 'Contacts', 'Annex A', 'Annex B', 'Amendments', 'Signatures'][i]}`, 40, page === 1 ? 160 : 90);
    let y = page === 1 ? 190 : 120;
    if (clause[page]) {
      doc.fontSize(11).font('Helvetica-Bold').text(clause[page][0], 40, y).font('Helvetica').text(clause[page][1], 40, y + 18, { width: 500 });
      y += 70;
    }
    for (let k = 0; k < 4; k++) {
      doc.fontSize(10.5).text(filler[(i + k) % filler.length], 40, y, { width: 500 });
      y += 70;
    }
    doc.fontSize(8).text(`Page ${n} of ${count}`, 40, 775, { lineBreak: false });
  });
  write(path.join(C, 'master-service-agreement-24-pages.pdf'), await pdf(agreement));
  write(path.join(C, 'simulate-transient-schedule.pdf'), await pdf([(doc) => {
    doc.fontSize(14).text('SCHEDULE OF HANDLING FEES').moveDown().fontSize(11).text('Pallet in: INR 45.00. Pallet out: INR 45.00. Cold room, per pallet per day: INR 120.00.');
  }]));
  write(path.join(C, 'damaged-file.pdf'), Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nthis file stops here, on purpose \u0000\u0000\u0000'));

  // --- ZIPs: the folder under each firm is a client ---
  const zipOf = (root) => {
    const files = {};
    const walk = (dir, rel = '') => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      if (e.name.startsWith('.')) return;
      if (e.isDirectory()) walk(path.join(dir, e.name), `${rel}${e.name}/`);
      else files[`${rel}${e.name}`] = new Uint8Array(fs.readFileSync(path.join(dir, e.name)));
    });
    walk(root);
    return zipSync(files);
  };
  write(path.join(out, 'northwind-fixtures.zip'), zipOf(path.join(out, 'Northwind Accounting')));
  write(path.join(out, 'harbor-fixtures.zip'), zipOf(path.join(out, 'Harbor Ledger')));

  write(path.join(out, 'README-demo-script.md'), `# Demo files (synthetic)

Two ZIPs. In each, a top-level folder is a client. Import with **Clients & team -> Import a ZIP**.

| ZIP | Import it as | Creates / fills |
|---|---|---|
| northwind-fixtures.zip | owner@northwind.example (or your own firm) | Juniper Transit, Meridian Venue Works |
| harbor-fixtures.zip | owner@harbor.example (a second firm) | Cedar Fulfilment |

## Steps from the brief

1. **Text invoice and a scanned one** (Juniper): \`apex-steel-invoice-INV-1001.pdf\` (2 pages, 12 lines) and \`scanned-invoice-NAW-3087.png\`. Open each: rows, reported total, and the handwritten note ("recd. 2 rods short ??", a blurred name) shown as unclear. \`apex-steel-invoice-INV-1002-total-mismatch.pdf\` shows the total-mismatch warning.
2. **Buried clause** (Cedar, Harbor firm): ask "How long do I have to file a claim for a delayed temperature-controlled shipment?". The answer is on page 17 (48 hours) and page 23 amends it to 72 hours, so the conflict is shown. Unanswerable: "What is the CEO salary?".
3. **Upload while querying**: ask something in Juniper while importing the other ZIP. \`copy-of-apex-steel-invoice-INV-1001.pdf\` is the same file again, so it is reported as a duplicate and gives no second hit. \`damaged-file.pdf\` fails without stopping the rest. \`simulate-transient-schedule.pdf\` fails once, then is retried (needs DEMO_FAULTS=true).
4. **Evaluation**: see EVALUATION.md and run \`npm test\` in Backend.
5. **Two firms**: ask "Who supplied our steel rod?" in Juniper (Apex Steel Traders and Northern Alloy Works, ~118-121 per rod) and in Meridian (Borealis Metals, 131). Sign in as asha@ (Juniper only): the Meridian link is denied. Sign in as owner@harbor.example: the Juniper link is denied.

Other questions that work: the vendor register's cancelled vendor (row 137, Coastal Freight Co), the maintenance dates in the service notice, the GSTIN in the registration certificate.
`);

  console.log('Created:');
  (function list(dir, depth = 0) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
      console.log(`${'  '.repeat(depth + 1)}${e.name}${e.isDirectory() ? '/' : ` (${(fs.statSync(path.join(dir, e.name)).size / 1024).toFixed(0)} KB)`}`);
      if (e.isDirectory()) list(path.join(dir, e.name), depth + 1);
    });
  })(out);
}

main().catch((e) => { console.error(e); process.exit(1); });
