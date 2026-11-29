import { catalog, barcodeFor } from './catalog.ts';
import { available, recorded, day, empty, password, type State, type User, type Product, type Draft, type Refund, type Offer, type ImportJob, type Location } from '../core/model.ts';
import { type Registry } from '../core/registry.ts';

export const DEMO_PASSWORD = 'SmartPOS-Demo2026!';
const DAY = 86400000;
const HOUR = 3600000;
export function buildDemo(s: State, registry: Registry, now: Date, staffPassword = DEMO_PASSWORD) {
    if (s.users.length !== 1 || s.users[0].role !== 'Owner' || !s.users[0].active || s.products.length || s.locations.length || s.batches.length || s.sales.length || s.drafts.length || s.offers.length || s.refunds.length || s.imports.length || s.audit.length || s.sessions.length) {
        throw Error('Demo seed requires a freshly migrated database with only one active owner and no business records. No existing data was changed.');
    }
    const owner = s.users[0];
    const when = (days: number, hours = 0) => new Date(now.getTime() + days * DAY + hours * HOUR);
    const iso = (days: number) => when(days).toISOString();
    let rng = 98231;
    const random = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296);
    const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
    function run<T>(action: string, body: Record<string, unknown>, u: User, n: Date): T {
        const route = registry[action];
        if (!route || route.roles !== 'public' && !route.roles.includes(u.role)) throw Error(`Missing or forbidden demo action ${action}`);
        return route.run({ s, u, n, body, token: '' }) as T;
    }
    const staff = [
        ['Ayesha Khan', 'demo.manager', 'Manager'],
        ['Bilal Ahmed', 'demo.manager2', 'Manager'],
        ['Sara Malik', 'demo.cashier', 'Cashier'],
        ['Hamza Ali', 'demo.cashier2', 'Cashier'],
        ['Mariam Noor', 'demo.cashier3', 'Cashier'],
        ['Usman Raza', 'demo.inactive', 'Cashier']
    ] as const;
    for (const [name, username, role] of staff) run('staff.save', { name, username, role, password: staffPassword, active: username !== 'demo.inactive' }, owner, when(-95));
    const manager = s.users.find(u => u.username === 'demo.manager')!;
    const cashiers = s.users.filter(u => u.role === 'Cashier' && u.active);
    const locations = new Map<string, string>();
    for (const shelf of new Set(catalog.map(p => p[4]).filter(Boolean))) {
        const l = run<Location>('locations.save', { name: shelf }, manager, when(-94));
        locations.set(shelf, l.id);
    }
    const temporary = run<Location>('locations.save', { name: 'Temporary display' }, manager, when(-94));
    const products = catalog.map(([name, category, price, cost, shelf, life], i) => {
        const born = i >= 59 ? -4 : -93;
        const p = run<Product>('products.save', { name, barcode: barcodeFor(i), price, category, threshold: i < 35 ? 12 : 5, location: shelf ? locations.get(shelf) : temporary.id }, manager, when(born));
        if (i < 59) {
            // Short-life goods are replenished in the sales loop, not given unrealistic expiry dates.
            if (life === null || life > 15) run('stock.receive', { product: p.id, quantity: i < 35 ? 420 : 160, cost, expiry: life === null ? '' : day(when(born + life)) }, manager, when(born));
        } else if (i !== 61) {
            run('stock.receive', { product: p.id, quantity: 18, cost, expiry: life === null ? '' : day(when(born + life)) }, manager, when(born));
        }
        return p;
    });
    run('locations.delete', { id: temporary.id, confirm: true }, manager, when(-3));
    const offerDefs = [
        ['Weekend savings 5%', 'percent', 5, -75, -72],
        ['Grocery week 8%', 'percent', 8, -48, -43],
        ['Basket saving PKR 50', 'fixed', 50, -23, -20],
        ['Storewide savings 5%', 'percent', 5, -1, 3],
        ['Next weekend flat PKR 75', 'fixed', 75, 6, 9],
        ['Cancelled promotion', 'percent', 15, 12, 14]
    ] as const;
    for (const [name, kind, value, start, end] of offerDefs) {
        const o = run<Offer>('offers.save', { name, kind, value, start: iso(start), end: iso(end) }, manager, when(-92));
        if (name.startsWith('Cancelled')) run('offers.cancel', { id: o.id }, manager, when(-2));
    }
    for (let d = -89; d <= 0; d++) {
        const saleTime = when(d, -2);
        const count = d < -30 ? int(3, 6) : int(5, 8);
        for (let j = 0; j < count; j++) {
            const t = new Date(saleTime.getTime() + j * 600000);
            const cashier = cashiers[(j + Math.abs(d)) % cashiers.length];
            const picked = new Set<number>();
            while (picked.size < (j % 3) + 2) {
                const i = random() < 0.78 ? int(0, 34) : int(35, 55);
                picked.add(i);
            }
            const items = [...picked].map(i => {
                const p = products[i];
                const quantity = int(1, i < 35 ? 3 : 2);
                if (available(s, p.id, t) < quantity) {
                    const life = catalog[i][5];
                    run('stock.receive', { product: p.id, quantity: life !== null && life <= 15 ? 16 : 150, cost: catalog[i][3], expiry: life === null ? '' : day(new Date(t.getTime() + life * DAY)) }, manager, t);
                }
                return { product: p.id, quantity };
            });
            const draft = run<{ draft: Draft; quote: { total: number } }>('drafts.save', { items }, cashier, t);
            run('sales.push', { draft: draft.draft.id, key: `demo-sale-${d}-${j}`, paid: (draft.quote.total / 100).toFixed(2), paymentChecked: true }, cashier, t);
        }
    }
    // Every refund lifecycle, including an unresolved external outcome and two dispositions.
    const recent = s.sales.filter(x => x.at >= iso(-5)).slice(-12);
    for (let i = 0; i < 9; i++) {
        const sale = recent[i];
        const actor = s.users.find(u => u.id === sale.owner)!;
        const line = sale.lines[0];
        const t = new Date(Date.parse(sale.at) + 5 * 60000);
        const r = run<Refund>('refunds.request', { sale: sale.id, product: line.product, quantity: i === 5 ? line.quantity : 1, reason: ['Wrong item purchased', 'Changed mind', 'Packaging damaged', 'Duplicate purchase', 'External refund reconciliation', 'Returned unopened', 'Damaged packaging', 'Awaiting inspection', 'Incorrect size'][i] }, actor, t);
        if (i === 0 || i === 8) continue;
        run('refunds.review', { id: r.id, decision: i === 2 ? 'Reject' : 'Approve' }, manager, t);
        if (i === 2 || i === 1) continue;
        if (i === 4) {
            run('refunds.complete', { id: r.id, confirm: false, issue: 'External payment reference requires reconciliation (demo)' }, manager, t);
            continue;
        }
        run('refunds.complete', { id: r.id, confirm: true, reference: `DEMO-REF-${i}` }, manager, t);
        if (i === 7) continue;
        run('returns.inspect', { id: r.id, condition: i === 6 ? 'Damaged packaging; cannot resell' : 'Unopened; packaging intact' }, actor, t);
        run('returns.disposition', { id: r.id, decision: i === 6 ? 'Non-resellable' : 'Resellable' }, manager, t);
    }
    // Full-bill refund example, separate from the single-line and partial examples.
    const fullSale = recent[10];
    const fullActor = s.users.find(u => u.id === fullSale.owner)!;
    const fullTime = new Date(Date.parse(fullSale.at) + 5 * 60000);
    const full = run<Refund[]>('refunds.request', { sale: fullSale.id, items: fullSale.lines.map(l => ({ product: l.product, quantity: l.quantity, reason: 'Full bill returned unopened' })) }, fullActor, fullTime);
    for (const r of full) {
        run('refunds.review', { id: r.id, decision: 'Approve' }, manager, fullTime);
        run('refunds.complete', { id: r.id, confirm: true, reference: `DEMO-FULL-${r.id.slice(0, 8)}` }, manager, fullTime);
        run('returns.inspect', { id: r.id, condition: 'Unopened' }, fullActor, fullTime);
        run('returns.disposition', { id: r.id, decision: 'Resellable' }, manager, fullTime);
    }
    // Explicit low-stock, out-of-stock, expiry, blocked and unknown-cost examples.
    for (const [i, target] of [[0, 4], [3, 0], [12, 6], [28, 0]]) {
        const p = products[i];
        run('stock.adjust', { product: p.id, expected: recorded(s, p.id), target, reason: 'Demo physical stock count reconciliation' }, manager, when(0, -0.3));
    }
    run('stock.receive', { product: products[18].id, quantity: 14, cost: catalog[18][3], expiry: day(when(6)) }, manager, when(0, -0.3));
    run('stock.receive', { product: products[23].id, quantity: 9, cost: catalog[23][3], expiry: day(when(-1)) }, manager, when(-4));
    const blocked = run<{ id: string }>('stock.receive', { product: products[20].id, quantity: 7, cost: catalog[20][3], expiry: day(when(15)) }, manager, when(0, -0.3));
    run('stock.correct', { id: blocked.id, expiry: day(when(15)), blocked: true }, manager, when(0, -0.25));
    run('stock.adjust', { product: products[58].id, expected: recorded(s, products[58].id), target: recorded(s, products[58].id) + 5, reason: 'Demo count found stock with unknown purchase cost' }, manager, when(0, -0.25));
    for (const cashier of cashiers) run('drafts.save', { items: [{ product: products[6].id, quantity: 2 }, { product: products[14].id, quantity: 3 }] }, cashier, when(0, -0.2));
    const csvHeader = 'product_name,barcode,selling_price,storage_location\n';
    const preview = (csv: string) => run<ImportJob>('imports.preview', { filename: 'demo.csv', csv: csvHeader + csv }, manager, when(0, -0.15));
    const completed = preview(`Imported Hand Wash 250 ml,0099000900001,310,D02 - Personal care\n${products[1].name},${products[1].barcode},${products[1].price / 100},A01 - Rice and pulses\nKitchen Sponge,0099000900002,-20,\nCotton Cleaning Cloth,0099000900003,90,\nMicrofiber Cleaning Cloth,0099000900003,95,\n`);
    run('imports.choose', { job: completed.id, row: completed.rows[3].id }, manager, when(0, -0.14));
    run('imports.decide', { job: completed.id, row: completed.rows[1].id, decision: 'Replace' }, manager, when(0, -0.13));
    for (const row of completed.rows) run('imports.confirm', { job: completed.id, row: row.id, confirm: true }, manager, when(0, -0.12));
    preview(`New Dish Sponge,0099000900004,140,D01 - Household\n${products[2].name},${products[2].barcode},780,A01 - Rice and pulses\nPaper Napkins 20 pack,0099000900005,50,\nPaper Napkins 30 pack,0099000900005,55,\n`);
    const stale = preview(`${products[5].name},${products[5].barcode},185,A01 - Rice and pulses\n`);
    run('imports.decide', { job: stale.id, row: stale.rows[0].id, decision: 'Replace' }, manager, when(0, -0.10));
    run('products.save', { id: products[5].id, name: products[5].name, barcode: products[5].barcode, price: 180, category: products[5].category }, manager, when(0, -0.09));
    run('imports.confirm', { job: stale.id, row: stale.rows[0].id, confirm: true }, manager, when(0, -0.08));
    const cancelled = preview('Cancelled demo import,0099000900006,110,\n');
    run('imports.cancel', { job: cancelled.id }, manager, when(0, -0.07));
    // One actual threshold acceptance through the same advisory handler.
    const recommendations = run<Array<{ product: string; suggestion: number | null }>>('ai.recommendations', {}, manager, now);
    const suggestion = recommendations.find(r => r.product === products[0].id && r.suggestion !== null);
    if (suggestion) run('ai.accept', { product: suggestion.product, threshold: suggestion.suggestion, confirm: true }, manager, now);
    return summarize(s, registry, now);
}

export function summarize(s: State, registry: Registry, now: Date) {
    const owner = s.users[0];
    const query = (action: string) => registry[action].run({ s, u: owner, n: now, body: {}, token: '' });
    const alerts = query('alerts.list') as { stock: unknown[]; expiry: unknown[] };
    const ai = query('ai.recommendations') as Array<{ suggestion: number | null }>;
    const report = query('reports.summary') as { count: number; gross: number; refunded: number; net: number; units: number };
    return {
        users: s.users.length, products: s.products.length, categories: new Set(s.products.map(p => p.category)).size,
        locations: s.locations.length, batches: s.batches.length, completedSales: s.sales.length,
        saleLines: s.sales.reduce((sum, sale) => sum + sale.lines.length, 0), savedDrafts: s.drafts.filter(d => !d.completed).length,
        offers: s.offers.length, refunds: s.refunds.length,
        refundStates: Object.fromEntries(['Pending', 'Approved', 'Rejected', 'Refunded'].map(k => [k, s.refunds.filter(r => r.state === k).length])),
        resellableReturns: s.refunds.filter(r => r.disposition === 'Resellable').length,
        nonResellableReturns: s.refunds.filter(r => r.disposition === 'Non-resellable').length,
        imports: s.imports.length, importRows: s.imports.flatMap(j => j.rows).length,
        auditRecords: s.audit.length, stockAlerts: alerts.stock.length, expiryAlerts: alerts.expiry.length,
        actionableRecommendations: ai.filter(r => r.suggestion !== null).length,
        insufficientDataRecommendations: ai.filter(r => r.suggestion === null).length,
        last30Days: { sales: report.count, grossPKR: report.gross / 100, refundsPKR: report.refunded / 100, netPKR: report.net / 100, units: report.units }
    };
}

export function dryRunState(): State {
    const state = empty();
    state.users.push({ id: 'demo-dry-owner', name: 'Demo Owner', username: 'owner', role: 'Owner', active: true, password: password(DEMO_PASSWORD) });
    return state;
}
