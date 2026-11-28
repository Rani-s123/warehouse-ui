import { expect, test, request } from '@playwright/test';
import { API_BASE_URL, apiLogin, freeLocation, loadViaApi, sessionLogin, uniqueId, unloadViaApi } from './helpers';

test('removing a user’s access signs out their open session', async ({ page }) => {
  const { api: admin } = await apiLogin('admin');
  const username = uniqueId('e2e_revoke').toLowerCase();
  const password = `Pw-${uniqueId('rv')}`;
  const created = await admin.post('/api/users/', { data: { username, password, role: 'technician' } });
  expect(created.status()).toBe(201);
  const { id } = await created.json();

  const anon = await request.newContext({ baseURL: API_BASE_URL });
  const { token } = await (await anon.post('/api/auth/login/', { data: { username, password } })).json();
  await sessionLogin(page, token);
  await expect(page.getByRole('heading', { name: 'Warehouse map' })).toBeVisible();

  expect((await admin.delete(`/api/users/${id}/`)).status()).toBe(204);
  // The next map poll (<= 3 s) gets 401 and the UI returns to the login page with an explanation.
  await expect(page).toHaveURL(/\/login$/, { timeout: 8_000 });
  await expect(page.getByText('Your session ended')).toBeVisible();
});

test('unloaded pallets remain visible as history on the Pallets page', async ({ page }) => {
  const { api, token } = await apiLogin('auditor');
  const { api: tech } = await apiLogin('technician');
  const code = await freeLocation(tech);
  const pallet = await loadViaApi(tech, code, { item_name: 'History check' });
  await unloadViaApi(tech, code);

  await sessionLogin(page, token, '/pallets');
  await page.getByRole('button', { name: 'Unloaded' }).click();
  await page.getByLabel('Search number, barcode, item or location').fill(pallet.pallet_number);
  const row = page.getByTestId(`pallet-row-${pallet.pallet_number}`);
  await expect(row).toContainText('History check');
  await expect(row).toContainText(`${code} (left)`);

  await page.getByRole('button', { name: 'In stock' }).click();
  await expect(row).toHaveCount(0);
  expect((await (await api.get(`/api/pallets/${pallet.id}/`)).json()).in_stock).toBe(false);
});
