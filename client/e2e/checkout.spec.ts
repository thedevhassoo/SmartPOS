import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
// Run against a disposable initialized database only.
test('owner registers stock and uses keyboard scanner simulation', async ({ page }) => {
    test.skip(!process.env.E2E_OWNER_PASSWORD, 'Set E2E_OWNER_PASSWORD for a disposable DB');
    await page.goto('/');
    await page.getByLabel('Username').fill(process.env.E2E_OWNER_USERNAME ?? 'owner');
    await page.getByLabel('Password', { exact: true }).fill(process.env.E2E_OWNER_PASSWORD!);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('link', { name: 'Point of sale' }).waitFor();
    await expect(page.getByRole('link', { name: 'CSV import', exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Storage locations', exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'CSV row decisions' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Location management' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Refunds & returns', exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Refund requests', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Refund management', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Returns & inspection', exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'Refunds & returns', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Verify original receipt' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Refund and return history' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Approve or reject refund' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Initial return inspection' })).toBeVisible();
    const barcode = '000' + randomUUID().replace(/-/g, '');
    const name = 'E2E-' + barcode.slice(-8);
    const make = await page.request.post('/api/products.save', { headers: { 'X-SmartPOS': '1' }, data: {
            name, barcode, price: '10', category: 'Testing'
        } });
    expect(make.ok()).toBeTruthy();
    const p = await make.json();
    const batch = await page.request.post('/api/stock.receive', { headers: { 'X-SmartPOS': '1' }, data: {
            product: p.id, quantity: 5, cost: '4'
        } });
    expect(batch.ok()).toBeTruthy();
    await page.getByRole('link', { name: 'Point of sale' }).click();
    await page.getByLabel('Barcode', { exact: true }).fill(barcode);
    await page.getByLabel('Barcode', { exact: true }).press('Enter');
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    await page.getByLabel('Barcode', { exact: true }).fill(barcode);
    await page.getByLabel('Barcode', { exact: true }).press('Enter');
    await expect(page.locator('.total-line strong')).toContainText('20.00');
    await expect(page.getByRole('button', { name: 'Push paid bill' })).toBeDisabled();
    const paid = page.getByLabel('Externally paid (PKR)');
    await paid.fill('19.99');
    await expect(page.getByText('Remaining amount', { exact: true })).toBeVisible();
    await expect(page.locator('.payment-shortfall strong')).toContainText('0.01');
    await expect(page.getByLabel('External payment received and checked')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Push paid bill' })).toBeDisabled();
    await paid.fill('50.00');
    await expect(page.locator('.payment-change strong')).toContainText('30.00');
    await page.getByLabel('External payment received and checked').check();
    await expect(page.getByRole('button', { name: 'Push paid bill' })).toBeEnabled();
    await page.getByRole('button', { name: 'Push paid bill' }).click();
    await expect(page.getByText('Sale completed.')).toBeVisible();
    await expect(page.locator('.receipt-content')).toContainText('50.00');
    await expect(page.locator('.receipt-content')).toContainText('30.00');
    await expect(page.locator('.receipt-content h2')).toContainText('20.00');
    const receiptId = (await page.locator('.receipt-content small').textContent())!.replace(/^Receipt /, '');
    const reopened = await page.request.post('/api/sales.receipt', {
        headers: { 'X-SmartPOS': '1' }, data: { id: receiptId }
    });
    expect(reopened.ok()).toBeTruthy();
    expect(await reopened.json()).toMatchObject({ total: 2000, cashReceived: 5000, changeDue: 3000 });
    await page.getByRole('link', { name: 'Receipts & history' }).click();
    await page.getByLabel('Receipt ID').fill(receiptId);
    await page.getByRole('button', { name: 'Find', exact: true }).click();
    await expect(page.locator('.receipt-details')).toContainText('50.00');
    await expect(page.locator('.receipt-details')).toContainText('30.00');
});
