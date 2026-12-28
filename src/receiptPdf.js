// Payment receipt as a real PDF (A4), in the company letter format:
// logo + India/Dubai offices, yellow/charcoal bars, Project details and
// Payment particulars tables, signatory and footer. Built in the browser with jsPDF.
import { fmtDate, amountInWords } from './emi.js';

const YELLOW = [242, 194, 0], DARK = [51, 51, 51], GREY = [110, 110, 110], LIGHT = [242, 242, 242];
const num = v => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const ddmmyyyy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : fmtDate(d); };
// "36, 37, 38, 39" → "36, 37, 38 & 39"
export const joinUnits = s => { const a = String(s || '').split(/\s*,\s*/).filter(Boolean); return a.length > 1 ? a.slice(0, -1).join(', ') + ' & ' + a[a.length - 1] : a.join(''); };

let assets = null;
async function loadAssets() {
  if (assets) return assets;
  const b64 = async (url) => {
    const r = await fetch(url); if (!r.ok) throw new Error('Could not load ' + url);
    const buf = new Uint8Array(await r.arrayBuffer()); let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const [{ jsPDF }, reg, bold, logo] = await Promise.all([
    import('jspdf'), b64('/fonts/receipt-sans.ttf'), b64('/fonts/receipt-sans-Bold.ttf'), b64('/mary-ann-quote-logo.png').catch(() => null),
  ]);
  assets = { jsPDF, reg, bold, logo };
  return assets;
}

export async function buildReceiptPdf({ payment, plan, plotNumber, project, summary, area }) {
  const { jsPDF, reg, bold, logo } = await loadAssets();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.addFileToVFS('rs.ttf', reg); doc.addFont('rs.ttf', 'RS', 'normal');
  doc.addFileToVFS('rsb.ttf', bold); doc.addFont('rsb.ttf', 'RS', 'bold');
  const font = (style, size, color = DARK) => { doc.setFont('RS', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const W = 210, L = 14, R = 196;
  const many = String(plotNumber || '').includes(',');
  const units = joinUnits(plotNumber);

  // Header
  if (logo) doc.addImage('data:image/png;base64,' + logo, 'PNG', L, 12, 31, 31);
  font('bold', 20); doc.text('MARY ANN ELITE PROPERTIES', 51, 23);
  font('bold', 7.5); doc.text('INDIA OFFICE', 51, 30);
  font('normal', 7, GREY); doc.text(['1st Floor, TELC Building, Arasaradi,', 'Madurai - 625 016', 'Ph: 88382 86576  |  96762 22700'], 51, 34, { lineHeightFactor: 1.35 });
  doc.setDrawColor(...YELLOW); doc.setLineWidth(0.6); doc.line(121, 27.5, 121, 43);
  font('bold', 7.5); doc.text('DUBAI OFFICE – Mary Ann Elite - FZCO', 124, 30);
  font('normal', 7, GREY); doc.text(['IFZA Business Park, Dubai Digital Park,', 'Building A1, #56660-001, Dubai Silicon Oasis', 'Ph: +971 56 955 7102  |  +971 56 677 4064'], 124, 34, { lineHeightFactor: 1.35 });
  font('normal', 7, DARK); doc.text('www.maryanneliteproperties.com', 51, 46.5);
  doc.setFillColor(...YELLOW); doc.rect(0, 49, W, 2.2, 'F');
  doc.setFillColor(...DARK); doc.rect(0, 52.2, W, 0.8, 'F');

  // Title + customer
  font('bold', 15); doc.text('PAYMENT RECEIPT', W / 2, 65, { align: 'center' });
  let y = 76;
  font('bold', 9); doc.text('Received from:', L, y); const lw = doc.getTextWidth('Received from:') + 1.8;
  font('normal', 9); doc.text(String(plan.customer_name || ''), L + lw, y);
  doc.text('Date: ' + ddmmyyyy(payment.paid_on), R, y, { align: 'right' });
  y += 7;
  font('bold', 9); doc.text('Mobile:', L, y);
  const ph = String(plan.phone || '').replace(/\D/g, '').slice(-10);
  const mw = doc.getTextWidth('Mobile:') + 1.8; font('normal', 9);
  doc.text(ph.length === 10 ? ph.slice(0, 5) + ' ' + ph.slice(5) : ph, L + mw, y);
  font('bold', 9); const rn = String(payment.receipt_no || '');
  const rw = doc.getTextWidth(rn) + 1.8; doc.text(rn, R, y, { align: 'right' }); font('normal', 9); doc.text('Receipt No.:', R - rw, y, { align: 'right' });

  // Table helper
  const table = (top, head, headRight, rows) => {
    const h = 8.8; let t = top;
    doc.setFillColor(...DARK); doc.rect(L, t, R - L, h, 'F');
    font('bold', 8, [255, 255, 255]); doc.text(head, L + 4, t + 5.7);
    if (headRight) doc.text(headRight, R - 4, t + 5.7, { align: 'right' });
    t += h;
    rows.forEach((r, i) => {
      const fill = r.hl ? YELLOW : i % 2 ? LIGHT : [255, 255, 255];
      doc.setFillColor(...fill); doc.rect(L, t, R - L, h, 'F');
      font(r.bold || r.hl ? 'bold' : 'normal', 8.5);
      doc.text(r.label, L + 4, t + 5.8);
      if (r.right != null) doc.text(String(r.right), R - 4, t + 5.8, { align: 'right' });
      if (r.value != null) doc.text(String(r.value), 94, t + 5.8, { maxWidth: R - 98 });
      t += h;
    });
    doc.setDrawColor(...DARK); doc.setLineWidth(0.3); doc.rect(L, top, R - L, t - top);
    return t;
  };
  const proj = [{ label: 'Project', value: project || '' }, { label: many ? 'Plot Nos.' : 'Plot No.', value: units }];
  const sq = Number(plan.total_area_sqft || 0) > 0 ? Number(plan.total_area_sqft) : Number(area || 0);
  const plotCost = Number(summary.total || 0);
  if (sq > 0) {
    const rate = plotCost / sq, rateTxt = Math.abs(rate - Math.round(rate)) < 0.01 ? num(Math.round(rate)) : num(Math.round(rate * 100) / 100);
    proj.push({ label: 'Total area / Rate', value: num(sq) + ' sq ft' + (many ? ' (' + String(plotNumber).split(',').length + ' plots)' : '') + (plotCost > 0 ? ' / ₹' + rateTxt + ' per sq ft' : '') });
  }
  y = table(96, 'PROJECT DETAILS', '', proj) + 7;

  const regAmt = Number(plan.registration_amount || 0), total = plotCost + regAmt;
  const after = Number(summary.paidUpTo || 0), amt = Number(payment.amount || 0), before = Math.max(0, after - amt);
  const nPlots = many ? String(plotNumber).split(',').length : 1;
  const pay = regAmt > 0
    ? [{ label: 'Total plot cost', right: num(plotCost) }, { label: 'Registration charges' + (nPlots > 1 && regAmt % nPlots === 0 ? ' (' + nPlots + ' × ₹' + num(regAmt / nPlots) + ')' : ''), right: num(regAmt) }, { label: 'Total amount', right: num(total), bold: true }]
    : [{ label: 'Total amount', right: num(total) }];
  if (before > 0) pay.push({ label: 'Paid earlier', right: num(before) });
  pay.push({ label: 'Amount received (this receipt)', right: '₹' + num(amt), hl: true });
  pay.push({ label: 'Balance payable', right: num(Math.max(0, total - after)), bold: true });
  y = table(y, 'PAYMENT PARTICULARS', 'AMOUNT (₹)', pay) + 9;

  // Details below the table
  const line = (label, value) => { font('bold', 8.5); doc.text(label, L, y); const lx = doc.getTextWidth(label) + 1.8; font('normal', 8.5); doc.text(String(value), L + lx, y, { maxWidth: R - L - lx }); y += 6.5; };
  line('Amount in words:', amountInWords(amt));
  line('Payment date:', ddmmyyyy(payment.paid_on));
  line('Payment mode:', payment.mode + (payment.reference ? '  |  Ref / UTR: ' + payment.reference : ''));
  if (payment.note) line('Note:', payment.note);
  y += 3; font('normal', 8.5);
  doc.text('Received the above payment towards ' + (many ? 'Plot Nos. ' : 'Plot No. ') + units + (project ? ', ' + project : '') + '.', L, y, { maxWidth: R - L });

  // Signatory + footer
  font('bold', 9); doc.text('For MARY ANN ELITE PROPERTIES', R, 253, { align: 'right' });
  font('normal', 8, GREY); doc.text('Authorised Signatory', R, 270, { align: 'right' });
  font('normal', 7, GREY); doc.text('This is a computer-generated receipt.', L, 270);
  doc.setFillColor(...YELLOW); doc.rect(0, 283, W, 1.8, 'F');
  font('normal', 7, GREY); doc.text('Turning Dreams into Reality  •  www.maryanneliteproperties.com', W / 2, 290, { align: 'center' });
  return doc;
}

export const receiptFileName = (payment, plan) =>
  ('Receipt_' + String(payment.receipt_no || payment.id).replace(/[^\w-]+/g, '-') + '_' + String(plan.customer_name || '').trim().replace(/[^\w]+/g, '_')).replace(/_+$/, '') + '.pdf';
