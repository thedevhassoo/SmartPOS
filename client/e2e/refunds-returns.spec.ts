import { test, expect } from '@playwright/test';

for (const role of ['Owner', 'Manager', 'Cashier'] as const) {
    test(`${role} sees one refund and return workspace with appropriate controls`, async ({ page }) => {
        // Mock API responses to isolate navigation and role-specific UI from the database.
        await page.route('**/api/**', async route => {
            const action = new URL(route.request().url()).pathname.split('/').pop();
            const data = action === 'me'
                ? { id: 'test-user', name: 'Test User', username: 'test', role }
                : [];
            await route.fulfill({ json: data });
        });
        await page.goto('/refund-requests');
        await expect(page).toHaveURL(/\/refunds$/);
        await expect(page.getByRole('link', { name: 'Refunds & returns', exact: true })).toHaveCount(1);
        await expect(page.getByRole('heading', { name: 'Verify original receipt' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Initial return inspection' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Refund and return history' })).toBeVisible();
        const count = role === 'Cashier' ? 0 : 1;
        await expect(page.getByRole('heading', { name: 'Approve or reject refund' })).toHaveCount(count);
        await expect(page.getByRole('heading', { name: 'Record external refund outcome' })).toHaveCount(count);
        await expect(page.getByRole('heading', { name: 'Authorized stock disposition' })).toHaveCount(count);
        await page.goto('/refund-management');
        await expect(page).toHaveURL(/\/refunds$/);
        await page.goto('/returns');
        await expect(page).toHaveURL(/\/refunds$/);
    });
}
