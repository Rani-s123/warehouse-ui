import { expect, test } from '@playwright/test';
import { apiLogin, cell, freeLocation, getMap, loadViaApi, sessionLogin, unloadViaApi } from './helpers';

const GREEN = 'rgb(46, 125, 50)';
const RED = 'rgb(198, 40, 40)';

test('map shows all 25 locations with colour plus text, a distinct A1 and a legend', async ({ page }) => {
  const { api, token } = await apiLogin('technician');
  // Guarantee at least one occupied and one free location so both colours are checked.
  const code = await freeLocation(api);
  await loadViaApi(api, code);
  try {
    const map = await getMap(api);
    await sessionLogin(page, token);
    await expect(cell(page, 'A1')).toHaveAttribute('data-state', 'transfer');

    const cells = page.locator('[data-testid^="cell-"][data-state]');
    await expect(cells).toHaveCount(25);
    await expect(page.locator('[data-state="occupied"]')).toHaveCount(map.summary.occupied);
    await expect(page.locator('[data-state="free"]')).toHaveCount(map.summary.free);
    await expect(page.getByTestId('summary-occupied')).toHaveText(`Occupied ${map.summary.occupied}`);
    await expect(page.getByTestId('summary-free')).toHaveText(`Free ${map.summary.free}`);

    for (const loc of map.locations) {
      const status = page.getByTestId(`cell-${loc.code}-status`);
      if (loc.is_transfer) {
        await expect(status).toContainText('Transfer');
        continue;
      }
      // State is conveyed by text as well as colour.
      await expect(status).toHaveText(loc.pallet ? 'Occupied' : 'Free');
      await expect(cell(page, loc.code)).toHaveCSS('background-color', loc.pallet ? RED : GREEN);
    }
    const a1Color = await cell(page, 'A1').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect([GREEN, RED]).not.toContain(a1Color);

    const legend = page.getByTestId('map-legend');
    await expect(legend).toContainText('Free storage location');
    await expect(legend).toContainText('Occupied storage location');
    await expect(legend).toContainText('A1 transfer point');

    await cell(page, 'A1').click();
    await expect(page.getByTestId('location-panel')).toContainText('A1 is the transfer point');
    await cell(page, code).click();
    await expect(page.getByTestId('pallet-details')).toBeVisible();
    await expect(cell(page, code)).toHaveAttribute('aria-pressed', 'true');
  } finally {
    await unloadViaApi(api, code);
  }
});
