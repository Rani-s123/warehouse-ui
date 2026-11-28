import { expect, test } from '@playwright/test';
import { apiLogin, API_BASE_URL, credentials, freeLocation, loadViaApi, sessionLogin, cell, uiLogin, unloadViaApi } from './helpers';

test.describe('authentication', () => {
  test('rejects a wrong password and keeps the user on the login page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Username').fill(credentials('technician').username);
    await page.getByLabel('Password').fill('definitely-not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toContainText('Invalid username or password');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('protected pages redirect to login, and logout ends the session', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);

    // After signing in, the user lands on the page they originally asked for.
    const { username, password } = credentials('auditor');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Auditor dashboard' })).toBeVisible();
    await expect(page.getByTestId('current-user')).toContainText('Auditor');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('role-based UI', () => {
  test('admin sees every section including Users and Dashboard', async ({ page }) => {
    await uiLogin(page, 'admin');
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const name of ['Warehouse map', 'Pallets', 'Shuttle', 'Dashboard', 'Users']) {
      await expect(nav.getByRole('link', { name })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Load pallet' })).toBeVisible();
  });

  test('technician can operate stock but has no Dashboard/Users access', async ({ page }) => {
    await uiLogin(page, 'technician');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Load pallet' })).toBeVisible();

    await page.goto('/users');
    await expect(page.getByRole('alert')).toContainText('Access denied');
    await page.goto('/dashboard');
    await expect(page.getByRole('alert')).toContainText('Access denied');
  });

  test('auditor is read-only: can inspect a pallet but sees no Load/Unload controls', async ({ page }) => {
    const { api: adminApi } = await apiLogin('admin');
    const code = await freeLocation(adminApi);
    const pallet = await loadViaApi(adminApi, code, { item_name: 'Auditor inspection item' });
    try {
      const { token } = await apiLogin('auditor');
      await sessionLogin(page, token);
      await expect(cell(page, code)).toHaveAttribute('data-state', 'occupied');
      await cell(page, code).click();
      await expect(page.getByTestId('detail-pallet-number')).toHaveText(pallet.pallet_number);
      await expect(page.getByTestId('detail-item')).toHaveText('Auditor inspection item');
      await expect(page.getByRole('button', { name: /load pallet/i })).toHaveCount(0);
      await expect(page.getByRole('button', { name: /unload/i })).toHaveCount(0);
    } finally {
      await unloadViaApi(adminApi, code);
    }
  });
});

test.describe('backend enforces permissions (not just the UI)', () => {
  test('API rejects unauthenticated and wrong-role requests', async ({ playwright }) => {
    const anon = await playwright.request.newContext({ baseURL: API_BASE_URL });
    expect((await anon.get('/api/warehouse/map/')).status()).toBe(401);

    const { api: auditor } = await apiLogin('auditor');
    const load = await auditor.post('/api/stock/load/', {
      data: { pallet_number: 'X1', barcode: 'XXXX1', item_name: 'x', quantity: 1, destination: 'B2' },
    });
    expect(load.status()).toBe(403);
    expect((await auditor.post('/api/stock/unload/', { data: { location: 'B2' } })).status()).toBe(403);
    expect((await auditor.get('/api/users/')).status()).toBe(403);
    expect((await auditor.get('/api/dashboard/')).status()).toBe(200);

    const { api: tech } = await apiLogin('technician');
    expect((await tech.get('/api/dashboard/')).status()).toBe(403);
    expect((await tech.get('/api/users/')).status()).toBe(403);
    expect((await tech.get('/api/shuttle/')).status()).toBe(200);
  });
});
