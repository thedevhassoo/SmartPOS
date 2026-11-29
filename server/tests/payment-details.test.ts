import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, call, product, receive, now, MemoryStore } from './fixture.ts';
import { available, type Sale } from '../core/model.ts';
import { flattenState, hydrateState } from '../core/relational-repositories.ts';

function setup() {
    const state = fixture();
    const item = product(state, '000123', '850.25');
    receive(state, item, 3);
    const result = call(state, 'drafts.save', {
        items: [{ product: item.id, quantity: 1 }]
    }, 'cashier') as { draft: { id: string } };
    const payload = {
        draft: result.draft.id, key: result.draft.id, paid: '850.25', paymentChecked: true
    };
    return { state, item, payload };
}

test('payment: overpayment, exact change, audit and historical receipt survive persistence projection', () => {
    const { state, item, payload } = setup();
    const sale = call(state, 'sales.push', { ...payload, cashReceived: '1000.00' }, 'cashier') as Sale;
    assert.equal(sale.total, 85025);
    assert.equal(sale.cashReceived, 100000);
    assert.equal(sale.changeDue, 14975);
    assert.equal(available(state, item.id, now), 2);
    const rows = flattenState(state);
    assert.equal(rows.sales[0].cashReceived, 100000);
    assert.equal(rows.sales[0].changeDue, 14975);
    const restored = hydrateState(structuredClone(rows));
    const reopened = call(restored, 'sales.receipt', { id: sale.id }, 'cashier') as Sale;
    assert.equal(reopened.cashReceived, 100000);
    assert.equal(reopened.changeDue, 14975);
    const history = call(restored, 'sales.history') as Sale[];
    assert.equal(history[0].total, 85025);
    assert.equal(history[0].changeDue, 14975);
    const audit = restored.audit.find(row => row.action === 'sale.completed')!.detail as Record<string, unknown>;
    assert.equal(audit.cashReceived, 100000);
    assert.equal(audit.changeDue, 14975);
});

test('payment: exact tender records zero change, including zero-total bill', () => {
    const { state, payload } = setup();
    const sale = call(state, 'sales.push', { ...payload, cashReceived: '850.25' }, 'cashier') as Sale;
    assert.equal(sale.cashReceived, 85025);
    assert.equal(sale.changeDue, 0);
    const free = product(state, 'FREE', '0');
    receive(state, free, 1);
    const { draft } = call(state, 'drafts.save', { items: [{ product: free.id, quantity: 1 }] }, 'cashier') as { draft: { id: string } };
    const freeSale = call(state, 'sales.push', { draft: draft.id, key: draft.id, paid: '0', cashReceived: '0', paymentChecked: true }, 'cashier') as Sale;
    assert.equal(freeSale.cashReceived, 0);
    assert.equal(freeSale.changeDue, 0);
});

test('payment: rejects underpayment, invalid tender and changed bill without stock mutation', async () => {
    const { state, item, payload } = setup();
    const store = new MemoryStore(state);
    for (const cashReceived of ['850.24', '-1', '10.001', 'invalid', null]) {
        await assert.rejects(store.transaction(s => call(s, 'sales.push', { ...payload, cashReceived }, 'cashier')));
    }
    await assert.rejects(store.transaction(s => call(s, 'sales.push', { ...payload, paid: '1000', cashReceived: '1000' }, 'cashier')), /paid amount differs/i);
    assert.equal(store.state.sales.length, 0);
    assert.equal(available(store.state, item.id, now), 3);
    assert.equal(store.state.drafts[0].completed, null);
});

test('payment: retry retains original tender and rejects changed tender for same key', () => {
    const { state, item, payload } = setup();
    const input = { ...payload, cashReceived: '1000' };
    const first = call(state, 'sales.push', input, 'cashier') as Sale;
    const replay = call(state, 'sales.push', { ...input, cashReceived: '1000.00' }, 'cashier') as Sale;
    assert.equal(replay.id, first.id);
    assert.equal(replay.changeDue, first.changeDue);
    assert.throws(() => call(state, 'sales.push', { ...input, cashReceived: '1200' }, 'cashier'), /different payload/);
    assert.equal(available(state, item.id, now), 2);
    assert.equal(state.sales.length, 1);
});

test('payment: legacy callers preserve unknown tender and their original retry contract', () => {
    const { state, payload } = setup();
    const sale = call(state, 'sales.push', payload, 'cashier') as Sale;
    assert.equal(sale.cashReceived, null);
    assert.equal(sale.changeDue, null);
    assert.equal(sale.id, (call(state, 'sales.push', payload, 'cashier') as Sale).id);
    assert.throws(() => call(state, 'sales.push', { ...payload, cashReceived: '850.25' }, 'cashier'), /different payload/);
});
