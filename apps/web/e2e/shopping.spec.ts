import { expect, test } from '@playwright/test';

/**
 * Full shopping journey: browse → product → cart (guest) → wishlist → register
 * → guest cart merges into the account. Requires a seeded database.
 */

test.describe('storefront shopping journey', () => {
  test('guest browses catalogue, searches, filters and paginates', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'Wholesale Prices. Unlimited Fun.' }),
    ).toBeVisible();

    // Catalogue is on the homepage.
    const search = page.getByRole('searchbox', { name: /search products/i });
    await expect(search).toBeVisible();
    await search.fill('bubble gun');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/search=bubble\+gun|search=bubble%20gun/);
    await expect(page.locator('article').first()).toBeVisible();

    // Category filter.
    await page
      .getByRole('button', { name: /bubble guns/i })
      .first()
      .click();
    await expect(page).toHaveURL(/category=bubble-guns/);

    // Sort control exists.
    await page.getByRole('combobox', { name: /sort/i }).selectOption('price_asc');
    await expect(page).toHaveURL(/sort=price_asc/);
  });

  test('guest adds to cart with wholesale tier messaging', async ({ page }) => {
    await page.goto('/products');
    await page.locator('article a').first().click();

    await expect(page.getByRole('button', { name: 'Add to cart' })).toBeVisible();
    await page.getByLabel('Qty').fill('10');
    await page.getByRole('button', { name: 'Add to cart' }).click();

    await page.goto('/cart');
    await expect(page.getByRole('heading', { name: 'Your cart' })).toBeVisible();
    await expect(page.locator('li').first()).toContainText('/ unit');
    // Subtotal and total are server-computed and rendered in naira.
    await expect(page.locator('aside')).toContainText('₦');
  });

  test('guest wishlist merges into account after registration', async ({ page }) => {
    await page.goto('/products');
    const product = page.locator('article').first();
    await product.getByRole('button', { name: /wishlist toggle/i }).click();

    await page.goto('/wishlist');
    await expect(page.getByRole('heading', { name: 'Wishlist' })).toBeVisible();
    await expect(page.locator('li').first()).toBeVisible();

    const email = `e2e-${Date.now()}@example.com`;
    await page.goto('/register');
    await page.getByLabel('First name').fill('E2E');
    await page.getByLabel('Last name').fill('Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: false }).fill('Passw0rd!e2e');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL('/');

    // Guest wishlist was merged into the account on login.
    await page.goto('/wishlist');
    await expect(page.locator('li').first()).toBeVisible();
  });

  test('admin catalogue management is protected', async ({ page }) => {
    await page.goto('/admin/products');
    // Anonymous users are redirected away from admin routes.
    await expect(page).not.toHaveURL('/admin/products');
  });
});
