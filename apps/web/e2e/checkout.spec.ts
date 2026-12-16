import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

/**
 * Iteration 3 e2e: checkout → payment (mock provider) → order tracking →
 * admin COD collection. Requires the API + seeded DB. The mock provider is a
 * development stand-in — no real Bachs charge happens here.
 */
const SHOTS = path.resolve(import.meta.dirname, '../../../screenshots/iteration-3');

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();
  await page.waitForURL((url) => !url.pathname.includes('/login'));
}

async function addFirstProductToCart(page: Page, quantity: number) {
  await page.goto('/products');
  await page.locator('article a').first().click();
  await page.getByLabel(/qty/i).fill(String(quantity));
  await page.getByRole('button', { name: 'Add to cart' }).click();
  await expect(page.getByRole('button', { name: /adding|add to cart/i })).toBeVisible();
}

async function fillCheckoutForm(page: Page) {
  await page.getByLabel('Full name', { exact: true }).fill('E2E Customer');
  await page.getByLabel('Email').fill('e2e@test.dev');
  await page.getByLabel('Phone', { exact: true }).fill('08012345678');
  await page.getByLabel('Recipient full name').fill('E2E Customer');
  await page.getByLabel('Recipient phone').fill('08012345678');
  await page.getByLabel('State').selectOption('Lagos');
  await page.getByLabel('City / area').fill('Ikeja');
  await page.getByLabel('Street address').fill('10 E2E Street');
}

const stamp = Date.now().toString(36);
const customer = { email: `e2e-${stamp}@test.dev`, password: 'Password123!' };

test.describe('checkout and payments', () => {
  test('full online payment flow', async ({ page }) => {
    // Register a fresh customer.
    await page.goto('/register');
    await page.getByLabel(/first name/i).fill('E2E');
    await page.getByLabel(/last name/i).fill('Customer');
    await page.getByLabel(/email/i).fill(customer.email);
    await page.getByLabel(/password/i).fill(customer.password);
    await page.getByRole('button', { name: /create account|register|sign up/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/register'));

    await addFirstProductToCart(page, 10);
    await page.goto('/checkout');
    await expect(page.getByRole('heading', { name: 'Checkout' })).toBeVisible();
    await fillCheckoutForm(page);
    await page.screenshot({ path: `${SHOTS}/01-checkout-page.png`, fullPage: true });

    // Delivery method selection.
    await page.getByText('Express delivery').click();
    await expect(page.getByText(/estimated 1–3/i)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/02-delivery-method.png`, fullPage: true });

    // Full online payment.
    await page.getByText('Pay online now').click();
    await page.screenshot({ path: `${SHOTS}/03-full-online-payment.png`, fullPage: true });

    await page.getByRole('button', { name: /pay ₦?[\d,.]+ now/i }).click();

    // Mock hosted checkout → simulate a verified payment.
    await page.waitForURL('**/payment/simulator**');
    await page.screenshot({ path: `${SHOTS}/05-payment-simulator.png`, fullPage: true });
    await page.getByRole('button', { name: 'Simulate success' }).click();

    await page.waitForURL('**/payment/result**');
    await expect(page.getByText(/payment confirmed/i)).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: `${SHOTS}/06-payment-confirmed.png`, fullPage: true });

    // Order history + detail.
    await page.goto('/orders');
    await expect(page.getByText(/BR-\d{4}-/)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/07-order-history.png`, fullPage: true });
    await page
      .locator('a', { hasText: /BR-\d{4}-/ })
      .first()
      .click();
    await expect(page.getByText('Tracking')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/08-order-detail-tracking.png`, fullPage: true });
  });

  test('COD commitment fee + admin balance collection', async ({ page }) => {
    await login(page, customer.email, customer.password);
    await addFirstProductToCart(page, 10);
    await page.goto('/checkout');
    await fillCheckoutForm(page);

    // COD breakdown is shown before paying.
    await page.getByText('Pay on Delivery').click();
    await expect(page.getByText(/commitment/i).first()).toBeVisible();
    await expect(page.getByText(/balance at delivery/i)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/04-cod-commitment-breakdown.png`, fullPage: true });

    await page.getByRole('button', { name: /pay ₦?[\d,.]+ now/i }).click();
    await page.waitForURL('**/payment/simulator**');
    await page.getByRole('button', { name: 'Simulate success' }).click();
    await page.waitForURL('**/payment/result**');
    await expect(page.getByText(/payment confirmed/i)).toBeVisible({ timeout: 15_000 });

    // Admin sees the order and collects the balance.
    await login(page, 'admin@bubblerush.test', 'Admin123!');
    await page.goto('/admin/orders');
    await expect(page.getByText(/BR-\d{4}-/).first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/09-admin-orders.png`, fullPage: true });
    await page
      .getByRole('link', { name: /BR-\d{4}-/ })
      .first()
      .click();
    await expect(page.getByText('Record delivery balance')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/10-admin-order-detail-cod.png`, fullPage: true });
  });

  test('mobile checkout layout', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, customer.email, customer.password);
    await addFirstProductToCart(page, 10);
    await page.goto('/checkout');
    await fillCheckoutForm(page);
    await page.screenshot({ path: `${SHOTS}/11-mobile-checkout.png`, fullPage: true });
    await page.goto('/orders');
    await page.screenshot({ path: `${SHOTS}/12-mobile-orders.png`, fullPage: true });
  });
});
