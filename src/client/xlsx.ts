// Colourful Excel workbooks and printable PDF tables, written in the browser with no library.
// An .xlsx file is a ZIP of XML parts; the look (coloured header per sheet, zebra rows, euro format,
// frozen header, filters, totals row) follows the zero-dependency writer in al-amin-al-tajir-crm.
// Parts are stored uncompressed, so no zlib is needed; the admin loads this file only on export.
export type Fmt = 'text' | 'money' | 'int' | 'num' | 'date';
export interface XSheet { name: string; title: string; note: string; accent: string; cols: { h: string; f: Fmt; w: number }[]; rows: (string | number | null)[][]; totals?: (string | number | null)[] }

const ACCENTS = ['3E5F86', '9C3B2A', '5E7A55', '8A6A1C', '1F5A5C', '22201C'];
const MONEY_H = /eur|price|cost|subtotal|discount|shipping|vat|total|debit|credit|balance|amount|paid|value/i;
const SUM_H = /debit|credit|subtotal|discount|shipping|vat|total|amount|paid/i;
const ISO = /^\d{4}-\d{2}-\d{2}/;
const num = (v: unknown) => typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null;

/** Turn the rows the admin already builds for CSV (first row = headers) into a styled sheet. */
export function fromRows(name: string, title: string, rows: (string | number)[][], o: { sum?: boolean; accent?: number } = {}): XSheet {
  const [head, ...body] = rows;
  const cols = head.map((h, i) => {
    const vals = body.map(r => r[i]).filter(v => v !== '' && v !== null && v !== undefined);
    const allNum = vals.length > 0 && vals.every(v => num(v) !== null);
    const f: Fmt = allNum && MONEY_H.test(String(h)) ? 'money' : allNum ? (vals.every(v => Number.isInteger(num(v))) ? 'int' : 'num') : vals.length && vals.every(v => ISO.test(String(v))) ? 'date' : 'text';
    const w = Math.min(48, Math.max(9, String(h).length + 2, ...vals.slice(0, 200).map(v => String(v).length + 2)));
    return { h: String(h).replace(/_/g, ' '), f, w: f === 'money' ? Math.max(w, 13) : w };
  });
  const data = body.map(r => r.map((v, i) => cols[i].f === 'money' || cols[i].f === 'num' || cols[i].f === 'int' ? num(v) ?? (v === '' ? null : v) : v));
  const totals = o.sum ? cols.map((c, i) => i === 0 ? 'Total' : c.f === 'money' && SUM_H.test(c.h) ? Math.round(data.reduce((s, r) => s + (typeof r[i] === 'number' ? r[i] as number : 0), 0) * 100) / 100 : null) : undefined;
  return { name: name.replace(/\.csv$/, ''), title, note: `Linoré · ${new Date().toISOString().slice(0, 10)} · ${data.length} rows · demo data`, accent: ACCENTS[(o.accent ?? 0) % ACCENTS.length], cols, rows: data, totals };
}

// ---------- ZIP (stored) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files: [string, string][]): Blob {
  const enc = new TextEncoder(), out: Uint8Array[] = [], dir: Uint8Array[] = [];
  let off = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), d = enc.encode(text), c = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    out.push(new Uint8Array(h.buffer), n, d);
    const e = new DataView(new ArrayBuffer(46));
    e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint16(14, 0x21, true);
    e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
    dir.push(new Uint8Array(e.buffer), n);
    off += 30 + n.length + d.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...out, ...dir, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------- workbook ----------
const x = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const col = (i: number) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const serial = (iso: string) => (Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 864e5;
// cell styles: 1 title, 2 note, 3+ header per accent, then body styles (plain / zebra) per format, then totals
const FMT_ID: Record<Fmt, number> = { text: 0, money: 164, int: 3, num: 4, date: 165 };
const BODY = (f: Fmt, zebra: boolean) => 3 + ACCENTS.length + (['text', 'money', 'int', 'num', 'date'] as Fmt[]).indexOf(f) * 2 + (zebra ? 1 : 0);
const TOTAL = (f: Fmt) => 3 + ACCENTS.length + 10 + (f === 'money' || f === 'num' || f === 'int' ? 1 : 0);
function styles() {
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>', ...ACCENTS.map(a => `<fill><patternFill patternType="solid"><fgColor rgb="FF${a}"/></patternFill></fill>`), '<fill><patternFill patternType="solid"><fgColor rgb="FFF4EEE2"/></patternFill></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FFEADFC8"/></patternFill></fill>'];
  const zebraFill = 2 + ACCENTS.length, totalFill = zebraFill + 1;
  const xf: string[] = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>', '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/>', '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>',
    ...ACCENTS.map((_, i) => `<xf numFmtId="0" fontId="3" fillId="${2 + i}" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`)];
  for (const f of ['text', 'money', 'int', 'num', 'date'] as Fmt[]) for (const z of [false, true]) xf.push(`<xf numFmtId="${FMT_ID[f]}" fontId="0" fillId="${z ? zebraFill : 0}" borderId="2" applyNumberFormat="1" applyFill="1" applyBorder="1"/>`);
  xf.push(`<xf numFmtId="0" fontId="4" fillId="${totalFill}" borderId="3" applyFont="1" applyFill="1" applyBorder="1"/>`, `<xf numFmtId="164" fontId="4" fillId="${totalFill}" borderId="3" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>
<fonts count="5"><font><sz val="11"/><color rgb="FF22201C"/><name val="Calibri"/></font><font><b/><sz val="18"/><color rgb="FF22201C"/><name val="Georgia"/></font><font><i/><sz val="10"/><color rgb="FF7C7263"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF22201C"/><name val="Calibri"/></font></fonts>
<fills count="${fills.length}">${fills.join('')}</fills>
<borders count="4"><border/><border><bottom style="medium"><color rgb="FFC9A646"/></bottom></border><border><bottom style="hair"><color rgb="FFE0D6C3"/></bottom></border><border><top style="medium"><color rgb="FF22201C"/></top></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xf.length}">${xf.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}
function sheetXml(s: XSheet): string {
  const last = col(s.cols.length - 1), H = 4, acc = ACCENTS.indexOf(s.accent) >= 0 ? ACCENTS.indexOf(s.accent) : 0;
  const cell = (r: number, i: number, v: string | number | null, st: number, f: Fmt) => {
    const ref = `${col(i)}${r}`;
    if (v === null || v === '') return `<c r="${ref}" s="${st}"/>`;
    if (f === 'date' && typeof v === 'string' && ISO.test(v)) return `<c r="${ref}" s="${st}"><v>${serial(v)}</v></c>`;
    if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${st}"><v>${v}</v></c>`;
    return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  };
  const rows = [`<row r="1" ht="30" customHeight="1">${cell(1, 0, s.title, 1, 'text')}</row>`, `<row r="2">${cell(2, 0, s.note, 2, 'text')}</row>`,
    `<row r="${H}" ht="22" customHeight="1">${s.cols.map((c, i) => cell(H, i, c.h, 3 + acc, 'text')).join('')}</row>`,
    ...s.rows.map((r, n) => `<row r="${H + 1 + n}">${s.cols.map((c, i) => cell(H + 1 + n, i, r[i] ?? null, BODY(c.f, n % 2 === 1), c.f)).join('')}</row>`)];
  const end = H + s.rows.length;
  if (s.totals) rows.push(`<row r="${end + 1}">${s.cols.map((c, i) => cell(end + 1, i, s.totals![i] ?? null, TOTAL(typeof s.totals![i] === 'number' ? 'money' : 'text'), 'text')).join('')}</row>`);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${H}" topLeftCell="A${H + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16"/>
<cols>${s.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>
${s.rows.length ? `<autoFilter ref="A${H}:${last}${end}"/>` : ''}<mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}
export function xlsx(sheets: XSheet[]): Blob {
  const names = sheets.map((s, i) => (s.title.replace(/[\\/?*[\]:']/g, ' ').slice(0, 28) || `Sheet${i + 1}`));
  const files: [string, string][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${sheets.map((s, i) => s.rows.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${x(names[i])}'!$A$4:$${col(s.cols.length - 1)}$${4 + s.rows.length}</definedName>` : '').join('')}</definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', styles()],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)] as [string, string]),
  ];
  return zip(files);
}
export function save(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

/** The same table as a branded page, printed (or saved as PDF) from a window opened inside the click. */
export function printSheet(s: XSheet, w: Window | null) {
  const fmt = (v: string | number | null, f: Fmt) => v === null || v === '' ? '' : f === 'money' && typeof v === 'number' ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(v) : f === 'date' && typeof v === 'string' ? v.slice(0, 10).split('-').reverse().join('/') : typeof v === 'number' ? new Intl.NumberFormat('fr-FR').format(v) : String(v);
  const right = (f: Fmt) => f === 'money' || f === 'num' || f === 'int';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${x(s.title)}</title><style>@page{size:A4 landscape;margin:12mm}body{margin:0;font:12px/1.45 'Segoe UI',system-ui,sans-serif;color:#22201C;background:#FBF8F1}
header{padding:18px 24px;background:#22201C;color:#F3EBDD;display:flex;justify-content:space-between;align-items:baseline}h1{margin:0;font:600 22px Georgia,serif;color:#E2C77E}header p{margin:0;font-size:11px;color:#D8CDB6}
.sel{height:8px;background:repeating-linear-gradient(90deg,#${s.accent} 0 18px,#C9A646 18px 22px,#F3EBDD 22px 26px)}table{width:calc(100% - 48px);margin:16px 24px;border-collapse:collapse}
th{background:#${s.accent};color:#fff;text-align:start;padding:7px 8px;font-size:11px}td{padding:6px 8px;border-bottom:1px solid #E7DFCF}tr:nth-child(even) td{background:#F4EEE2}.r{text-align:end;white-space:nowrap}
tfoot td{font-weight:700;border-top:2px solid #22201C;background:#EADFC8}button{position:fixed;right:16px;bottom:16px;padding:10px 16px;border:0;border-radius:20px;background:#9C3B2A;color:#fff;font-weight:600;cursor:pointer}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}@media print{button{display:none}body{background:#fff}}</style></head><body><header><h1>${x(s.title)}</h1><p>${x(s.note)}</p></header><div class="sel"></div>
<table><thead><tr>${s.cols.map(c => `<th${right(c.f) ? ' class="r"' : ''}>${x(c.h)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${s.cols.map((c, i) => `<td${right(c.f) ? ' class="r"' : ''}>${x(fmt(r[i] ?? null, c.f))}</td>`).join('')}</tr>`).join('')}</tbody>
${s.totals ? `<tfoot><tr>${s.cols.map((c, i) => `<td${right(c.f) ? ' class="r"' : ''}>${x(fmt(s.totals![i] ?? null, typeof s.totals![i] === 'number' ? 'money' : 'text'))}</td>`).join('')}</tr></tfoot>` : ''}</table><button type="button">Print / Save as PDF</button></body></html>`;
  if (!w) { location.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.document.querySelector('button')?.addEventListener('click', () => w.print());
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* button stays */ } }, 400);
}
