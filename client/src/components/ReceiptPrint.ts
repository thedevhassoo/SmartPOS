import { cash } from '../api';
import type { Row } from '../ui';

/** Print a dedicated document, never the live checkout or navigation. */
export function printReceipt(receipt: Row) {
    const frame = document.createElement('iframe');
    frame.title = 'Printable sale receipt';
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'fixed', width: '104mm', height: '1px', right: '0', bottom: '0', border: '0', opacity: '0', pointerEvents: 'none' });
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) { frame.remove(); throw new Error('Unable to open printable receipt.'); }
    doc.title = `SmartPOS receipt ${String(receipt.id ?? '')}`;
    const style = doc.createElement('style');
    style.textContent = `
        @page { margin: 3mm; }
        * { box-sizing: border-box; }
        body { margin: 0; font: 12px Arial, sans-serif; color: #111; background: white; }
        main { width: 100%; max-width: 100mm; margin: 0 auto; }
        h1 { font-size: 20px; text-align: center; margin: 0 0 5px; }
        h2 { font-size: 15px; margin: 10px 0 5px; }
        p { margin: 5px 0; overflow-wrap: anywhere; }
        .center { text-align: center; }
        .currency-note { font-size: 10px; text-align: right; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td {
            text-align: left;
            padding: 5px 3px;
            border-bottom: 1px solid #ddd;
            vertical-align: top;
            white-space: normal;
            overflow-wrap: anywhere;
            word-break: normal;
            overflow: visible;
            text-overflow: clip;
        }
        th:first-child { width: 29%; }
        th:nth-child(2) { width: 13%; min-width: 28px; white-space: nowrap; }
        th:nth-child(3) { width: 28%; }
        th:nth-child(4) { width: 30%; }
        @media (max-width: 65mm) {
            th, td { padding-inline: 1px; }
            th:nth-child(2) { width: 28px; }
            th:first-child { width: 26%; }
            th:nth-child(3), th:nth-child(4) { width: auto; }
        }
        th:not(:first-child), td:not(:first-child) { text-align: right; }
        .amount { font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
        tr { break-inside: avoid; }
        thead { display: table-header-group; }
        .totals { margin-top: 8px; break-inside: avoid; }
        .totals p { display: flex; justify-content: space-between; gap: 8px; }
        .totals span, .totals strong { min-width: 0; overflow-wrap: anywhere; }
        .totals strong { text-align: right; font-variant-numeric: tabular-nums; }
        .total { border-top: 1px dashed #111; padding-top: 7px; font-weight: bold; font-size: 19px; }
    `;
    doc.head.appendChild(style);
    const main = doc.createElement('main');
    function text(parent: HTMLElement, tag: string, content: string, className = '') {
        const el = doc!.createElement(tag);
        el.textContent = content;
        if (className) el.className = className;
        parent.appendChild(el);
        return el;
    }
    text(main, 'h1', 'SmartPOS');
    text(main, 'p', 'Main store | Completed sale', 'center');
    text(main, 'p', `Receipt: ${String(receipt.id ?? '')}`);
    const date = new Date(String(receipt.at ?? ''));
    text(main, 'p', Number.isNaN(date.getTime()) ? String(receipt.at ?? '') : new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(date) + ' PKT');
    text(main, 'p', 'Item amounts in PKR', 'currency-note');
    const amount = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formatAmount = (minorUnits: unknown) => amount.format(Number(minorUnits) / 100);
    const table = doc.createElement('table');
    const head = table.createTHead().insertRow();
    for (const label of ['Item', 'Qty', 'Price', 'Total']) text(head, 'th', label);
    const body = table.createTBody();
    for (const line of Array.isArray(receipt.lines) ? receipt.lines as Row[] : []) {
        const row = body.insertRow();
        text(row, 'td', String(line.name ?? ''));
        text(row, 'td', String(line.quantity ?? ''));
        text(row, 'td', formatAmount(line.price), 'amount');
        text(row, 'td', formatAmount(line.total), 'amount');
    }
    main.appendChild(table);
    const totals = doc.createElement('div');
    totals.className = 'totals';
    for (const [label, value] of [['Subtotal', receipt.subtotal], ['Discount', receipt.discount], ['Bill total', receipt.total]] as const) {
        const row = doc.createElement('p');
        if (label === 'Bill total') row.className = 'total';
        text(row, 'span', label);
        text(row, 'strong', cash(Number(value ?? 0)));
        totals.appendChild(row);
    }
    // Old sales did not record tender/change: never invent those amounts.
    for (const [label, value] of [['Amount paid (received)', receipt.cashReceived], ['Amount returned (change)', receipt.changeDue]] as const) {
        const row = doc.createElement('p');
        text(row, 'span', label);
        text(row, 'strong', typeof value === 'number' ? cash(value) : 'Not recorded');
        totals.appendChild(row);
    }
    main.appendChild(totals);
    text(main, 'p', 'Thank you for shopping with us.', 'center');
    doc.body.appendChild(main);
    win.addEventListener('afterprint', () => frame.remove(), { once: true });
    // Let the isolated document finish layout before opening the print dialog.
    window.setTimeout(() => {
        try { win.focus(); win.print(); }
        finally { window.setTimeout(() => frame.remove(), 60000); }
    }, 100);
}
