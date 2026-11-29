import { test, expect, type Page } from '@playwright/test';

const product = { id: 'product-1', name: 'Test product', barcode: '00123', price: 1000, available: 20, location: 'A' };
const quote = (quantity: number) => ({ lines: [{ product: product.id, name: product.name, quantity, price: 1000, subtotal: quantity * 1000, discount: 0, total: quantity * 1000 }], subtotal: quantity * 1000, discount: 0, total: quantity * 1000, offer: null });
const sale = (id: string, at: string, quantity = 1) => ({ id, at, ...quote(quantity), cashReceived: 5000, changeDue: 5000 - quantity * 1000 });
function gate() {
    let release!: () => void;
    const promise = new Promise<void>(resolve => { release = resolve; });
    return { promise, release };
}
async function mockApi(page: Page, role = 'Owner') {
    let quantity = 1;
    let holdQuote: ReturnType<typeof gate> | null = null;
    let holdPush: ReturnType<typeof gate> | null = null;
    let failPush = false;
    const calls: string[] = [];
    const payloads: unknown[] = [];
    await page.route('**/api/**', async route => {
        const action = new URL(route.request().url()).pathname.split('/').pop()!;
        const body = route.request().postDataJSON() ?? {};
        calls.push(action);
        let response: unknown = [];
        switch (action) {
            case 'me': response = { id: 'u1', role, name: 'Test User', username: 'test' }; break;
            case 'products.lookup': response = [product]; break;
            case 'drafts.quote': {
                const q = quote(body.items[0].quantity);
                if (holdQuote) await holdQuote.promise;
                response = q;
                break;
            }
            case 'drafts.save': quantity = body.items[0].quantity; response = { draft: { id: 'draft-1', items: body.items, saved: '2026-12-01T09:00:00Z' }, quote: quote(quantity) }; break;
            case 'sales.push':
                payloads.push(body);
                if (holdPush) await holdPush.promise;
                if (failPush) { await route.abort('failed'); return; }
                response = { ...sale('receipt-new', '2026-12-01T09:00:00Z', quantity), cashReceived: Math.round(Number(body.cashReceived) * 100), changeDue: Math.round(Number(body.cashReceived) * 100) - quantity * 1000 }; break;
            case 'sales.history': response = [sale('receipt-old', '2026-11-28T09:00:00Z'), sale('receipt-new', '2026-12-01T09:00:00Z')]; break;
            case 'audit.list': response = [{ id: 'audit-old', at: '2026-11-28T09:00:00Z', action: 'test' }, { id: 'audit-new', at: '2026-12-01T09:00:00Z', action: 'test' }]; break;
            case 'sales.receipt': response = sale(body.id, '2026-12-01T09:00:00Z'); break;
        }
        await route.fulfill({ json: response });
    });
    return { calls, payloads, pauseQuote: () => holdQuote = gate(), pausePush: () => holdPush = gate(), failNextPush: (value: boolean) => { failPush = value; } };
}
async function addProduct(page: Page) {
    await page.goto('/pos');
    const barcode = page.getByLabel('Barcode', { exact: true });
    await barcode.fill(product.barcode);
    await barcode.press('Enter');
    await expect(page.locator('.total-line strong')).toContainText('10.00');
}

test('quantity controls remain mounted during slow quotes and successful Push has no retry warning', async ({ page }) => {
    const mock = await mockApi(page);
    await addProduct(page);
    const plus = page.getByRole('button', { name: 'Increase quantity' });
    const minus = page.getByRole('button', { name: 'Decrease quantity' });
    const original = await plus.elementHandle();
    const pause = mock.pauseQuote();
    try {
        await plus.click();
        await expect(page.locator('.quantity-value')).toHaveText('2');
        await expect(plus).toBeVisible();
        await expect(minus).toBeVisible();
        expect(await original!.evaluate(element => element.isConnected)).toBe(true);
        await expect(page.getByRole('button', { name: 'Push paid bill' })).toBeDisabled();
        await minus.click();
        await expect(page.locator('.quantity-value')).toHaveText('1');
        await plus.click();
        await expect(page.locator('.quantity-value')).toHaveText('2');
    } finally { pause.release(); }
    await expect(page.locator('.total-line strong')).toContainText('20.00');
    await page.getByLabel('Externally paid (PKR)').fill('50.00');
    await page.getByLabel('External payment received and checked').check();
    const push = mock.pausePush();
    const warning = page.getByText('The prior Push has an uncertain outcome.', { exact: false });
    try {
        await page.getByRole('button', { name: 'Push paid bill' }).click();
        await expect.poll(() => mock.calls.includes('sales.push')).toBe(true);
        await expect(warning).toHaveCount(0);
    } finally { push.release(); }
    await expect(page.getByText('Sale completed.', { exact: true })).toBeVisible();
    await expect(warning).toHaveCount(0);
    await expect(page.locator('.receipt-content')).toContainText('30.00');
});

test('a failed Push retains the original payload for a safe retry', async ({ page }) => {
    const mock = await mockApi(page);
    await addProduct(page);
    await page.getByLabel('External payment received and checked').check();
    mock.failNextPush(true);
    await page.getByRole('button', { name: 'Push paid bill' }).click();
    await expect(page.getByText('The prior Push has an uncertain outcome.', { exact: false })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    mock.failNextPush(false);
    await page.getByRole('button', { name: 'Retry same Push' }).click();
    await expect(page.getByText('Sale completed.', { exact: true })).toBeVisible();
    expect(mock.payloads).toHaveLength(2);
    expect(mock.payloads[0]).toEqual(mock.payloads[1]);
});

test('management history loads automatically and sorts most recent first', async ({ page }) => {
    const mock = await mockApi(page);
    await page.goto('/receipts');
    await expect(page.getByRole('row').filter({ hasText: 'receipt-new' })).toBeVisible();
    const tables = page.locator('.tablewrap table');
    await expect(tables.nth(0).locator('tbody tr').first()).toContainText('receipt-new');
    await expect(tables.nth(1).locator('tbody tr').first()).toContainText('audit-new');
    expect(mock.calls).toContain('sales.history');
    expect(mock.calls).toContain('audit.list');
});

test('cashier receipt lookup does not request restricted management history', async ({ page }) => {
    const mock = await mockApi(page, 'Cashier');
    await page.goto('/receipts');
    await page.getByLabel('Receipt ID').fill('receipt-new');
    await page.getByRole('button', { name: 'Find', exact: true }).click();
    await expect(page.locator('.receipt-details')).toBeVisible();
    expect(mock.calls).not.toContain('sales.history');
    expect(mock.calls).not.toContain('audit.list');
});
