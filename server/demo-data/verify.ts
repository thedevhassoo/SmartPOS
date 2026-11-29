import assert from 'node:assert/strict';
import { available, type State } from '../core/model.ts';

export function verifyDemo(s: State, now: Date) {
    assert.equal(new Set(s.products.map(p => p.barcode)).size, s.products.length);
    assert(s.products.every(p => p.barcode.startsWith('0')));
    assert(s.batches.every(b => b.quantity >= 0));
    assert(s.products.every(p => available(s, p.id, now) >= 0));
    assert(s.products.some(p => available(s, p.id, now) === 0));
    assert(s.products.some(p => available(s, p.id, now) > 0 && available(s, p.id, now) <= p.threshold));
    assert.equal(new Set(s.sales.map(x => x.key)).size, s.sales.length);
    for (const sale of s.sales) {
        assert.equal(sale.total, sale.subtotal - sale.discount);
        assert.equal(sale.lines.reduce((n, l) => n + l.total, 0), sale.total);
        assert.equal(sale.lines.reduce((n, l) => n + l.discount, 0), sale.discount);
        assert(s.drafts.some(d => d.id === sale.draft && d.completed === sale.id));
        for (const l of sale.lines) {
            assert.equal(l.allocations.reduce((n, a) => n + a.quantity, 0), l.quantity);
            assert(l.allocations.every(a => s.batches.some(b => b.id === a.batch)));
            const reserved = s.refunds.filter(r => r.sale === sale.id && r.line === l.product && r.state !== 'Rejected');
            assert(reserved.reduce((n, r) => n + r.quantity, 0) <= l.quantity);
            assert(reserved.reduce((n, r) => n + r.amount, 0) <= l.total);
        }
    }
    assert(s.sales.some(x => x.offer !== null));
    for (const state of ['Pending', 'Approved', 'Rejected', 'Refunded']) assert(s.refunds.some(r => r.state === state));
    assert(s.refunds.some(r => r.disposition === 'Resellable' && r.restocked === r.quantity));
    assert(s.refunds.some(r => r.disposition === 'Non-resellable' && r.restocked === 0));
    for (const status of ['Preview', 'Applied', 'Skipped', 'Failed']) assert(s.imports.some(j => j.rows.some(r => r.status === status)));
    assert(s.imports.some(j => j.cancelled));
    assert(s.drafts.some(d => !d.completed));
    assert(s.sessions.length === 0);
}
