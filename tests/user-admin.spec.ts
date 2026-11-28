import { expect, test } from '@playwright/test';
import { API_BASE_URL, apiLogin, sessionLogin, uniqueId } from './helpers';

test('admin creates a technician, resets the password and removes access', async ({ page, playwright }) => {
  const { token } = await apiLogin('admin');
  const username = uniqueId('e2e_tech').toLowerCase();
  const firstPassword = `Pw-${uniqueId('one')}`;
  const secondPassword = `Pw-${uniqueId('two')}`;
  const anon = await playwright.request.newContext({ baseURL: API_BASE_URL });
  const login = (password: string) => anon.post('/api/auth/login/', { data: { username, password } });

  await sessionLogin(page, token, '/users');
  await page.getByRole('button', { name: 'Create user' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Username').fill(username);
  await dialog.getByLabel('Initial password').fill(firstPassword);
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByTestId('notice')).toContainText(`User ${username} created`);
  const row = page.getByTestId(`user-row-${username}`);
  await expect(row).toContainText(username);
  await expect(page.getByTestId(`user-status-${username}`)).toHaveText('Active');

  // The new account works and has the technician role.
  const firstLogin = await login(firstPassword);
  expect(firstLogin.status()).toBe(200);
  expect((await firstLogin.json()).user.role).toBe('technician');

  // Reset password: old one stops working, new one works.
  await row.getByRole('button', { name: 'Reset password' }).click();
  await page.getByRole('dialog').getByLabel('New password').fill(secondPassword);
  await page.getByRole('dialog').getByRole('button', { name: 'Set password' }).click();
  await expect(page.getByTestId('notice')).toContainText(`Password updated for ${username}`);
  expect((await login(firstPassword)).status()).toBe(400);
  expect((await login(secondPassword)).status()).toBe(200);

  // Remove access: login is refused afterwards.
  await row.getByRole('button', { name: 'Remove access' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove access' }).click();
  await expect(page.getByTestId(`user-status-${username}`)).toHaveText('Removed');
  expect((await login(secondPassword)).status()).toBe(400);
});

test('admin cannot remove their own access or create an admin via the API', async () => {
  const { api } = await apiLogin('admin');
  const me = await (await api.get('/api/auth/me/')).json();
  expect((await api.delete(`/api/users/${me.id}/`)).status()).toBe(403);
  const res = await api.post('/api/users/', {
    data: { username: uniqueId('x').toLowerCase(), password: 'Long-enough-pass-1', role: 'admin' },
  });
  expect(res.status()).toBe(400);
});
