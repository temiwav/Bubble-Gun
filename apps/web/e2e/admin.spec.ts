import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Admin journey: log in as the seeded ADMIN and visit every management page,
 * capturing the required screenshots. Requires a seeded database and the API
 * running with PAYMENT_PROVIDER=mock.
 */

const SHOTS = path.resolve(import.meta.dirname, '../../../screenshots/iteration-5');

async function loginAsAdmin(page: Page) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill('admin@bubblerush.test');
  await page.getByLabel(/password/i).fill('Admin123!');
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await page.waitForURL(/^(?!.*login).*$/, { timeout: 60_000 });
}

async function shot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true });
}

test.describe('admin area', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test('dashboard shows real metrics', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByText('Gross sales')).toBeVisible();
    await expect(page.getByText('COD outstanding')).toBeVisible();
    await shot(page, '01-dashboard');
  });

  test('product management list + editor', async ({ page }) => {
    await page.goto('/admin/products');
    await expect(page.getByRole('heading', { name: /product/i })).toBeVisible();
    await shot(page, '02-product-management');
    const edit = page.getByRole('link', { name: /edit/i }).first();
    if (await edit.count()) {
      await edit.click();
      await shot(page, '03-product-editor');
    }
  });

  test('inventory, orders, customers pages', async ({ page }) => {
    await page.goto('/admin/inventory');
    await expect(page.getByRole('heading', { name: 'Inventory' })).toBeVisible();
    await shot(page, '04-inventory');

    await page.goto('/admin/orders');
    await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
    await shot(page, '05-order-management');

    const firstOrder = page.locator('table a').first();
    if (await firstOrder.count()) {
      await firstOrder.click();
      await shot(page, '06-order-detail');
    }

    await page.goto('/admin/customers');
    await expect(page.getByRole('heading', { name: 'Customers' })).toBeVisible();
    await shot(page, '07-customers');
  });

  test('promotions, finance, refunds, reports', async ({ page }) => {
    await page.goto('/admin/promotions');
    await expect(page.getByRole('heading', { name: 'Promotions' })).toBeVisible();
    await shot(page, '08-promotions');

    await page.goto('/admin/finance');
    await expect(page.getByRole('heading', { name: 'Finance' })).toBeVisible();
    await shot(page, '09-finance');

    await page.goto('/admin/refunds');
    await expect(page.getByRole('heading', { name: 'Refunds' })).toBeVisible();
    await shot(page, '10-refunds');

    await page.goto('/admin/reports');
    await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible();
    await shot(page, '11-reports');
  });

  test('staff, settings, audit log', async ({ page }) => {
    await page.goto('/admin/staff');
    await expect(page.getByRole('heading', { name: 'Staff & roles' })).toBeVisible();
    await shot(page, '12-staff');

    await page.goto('/admin/settings');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await shot(page, '13-settings');

    await page.goto('/admin/audit-logs');
    await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
    await shot(page, '14-audit-logs');
  });

  test('admin area is hidden from customers', async ({ page, context }) => {
    await context.clearCookies();
    await page.goto('/login');
    await page.getByLabel(/email/i).fill('e2e@test.dev');
    await page.getByLabel(/password/i).fill('Test1234!');
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await page.waitForTimeout(1500);
    await page.goto('/admin');
    await expect(page).not.toHaveURL(/\/admin/);
  });

  test('mobile admin layout (390px)', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin');
    await expect(page.getByRole('button', { name: /menu/i })).toBeVisible();
    await page.getByRole('button', { name: /menu/i }).click();
    await page.getByRole('link', { name: 'Inventory' }).click();
    await expect(page).toHaveURL(/admin\/inventory/);
    await shot(page, '15-mobile-inventory');
  });
});
