import { expect, test } from '@playwright/test';
import { apiLogin, getMap, sessionLogin } from './helpers';

test('auditor dashboard matches live occupancy and shows a 7-day history', async ({ page }) => {
  const { api, token } = await apiLogin('auditor');
  await sessionLogin(page, token, '/dashboard');
  await expect(page.getByRole('heading', { name: 'Auditor dashboard' })).toBeVisible();

  const map = await getMap(api);
  await expect(page.getByTestId('stat-occupied')).toHaveText(String(map.summary.occupied));
  await expect(page.getByTestId('stat-free')).toHaveText(String(map.summary.free));
  expect(map.summary.occupied + map.summary.free).toBe(24);

  const rows = page.getByTestId('history-row');
  await expect(rows).toHaveCount(7);
  // Last point is "now" and must equal the live state; every day sums to capacity.
  const last = rows.last();
  await expect(last).toContainText('(now)');
  await expect(last.locator('td').nth(1)).toHaveText(String(map.summary.occupied));
  for (let i = 0; i < 7; i++) {
    const cells = rows.nth(i).locator('td');
    const occupied = Number(await cells.nth(1).textContent());
    const free = Number(await cells.nth(2).textContent());
    expect(occupied + free).toBe(24);
  }
  await expect(page.getByTestId('history-definition')).toContainText('end of that day');
});

test('every role can view the shuttle status from the database', async ({ page }) => {
  for (const role of ['technician', 'auditor', 'admin'] as const) {
    const { api, token } = await apiLogin(role);
    const shuttle = await (await api.get('/api/shuttle/')).json();
    await page.context().clearCookies();
    await sessionLogin(page, token, '/shuttle');
    await expect(page.getByTestId('shuttle-identifier')).toHaveText(shuttle.identifier);
    await expect(page.getByTestId('shuttle-status')).toHaveText(shuttle.status);
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${shuttle.battery_percent}%`);
  }
});
