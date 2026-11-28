import { devices, expect, test } from '@playwright/test';
import { apiLogin, cell, freeLocation, sessionLogin, uniqueId, unloadViaApi } from './helpers';

test.use({ ...devices['Pixel 7'] });

test('technician can navigate and load a pallet on a phone-sized screen', async ({ page }) => {
  const { api, token } = await apiLogin('technician');
  const code = await freeLocation(api);
  await sessionLogin(page, token);

  // The whole 5x5 grid fits without horizontal scrolling.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(cell(page, 'E5')).toBeInViewport();

  const palletNumber = uniqueId('MOB');
  try {
    await page.getByRole('button', { name: 'Load pallet', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByTestId('load-pallet-number').fill(palletNumber);
    await dialog.getByTestId('load-barcode').fill(uniqueId('BC'));
    await dialog.getByTestId('load-item-name').fill('Mobile item');
    await dialog.getByTestId('load-quantity').fill('7');
    await dialog.getByTestId('load-destination').selectOption(code);
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(cell(page, code)).toHaveAttribute('data-state', 'occupied');

    // Navigation lives in the drawer on small screens.
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: 'Shuttle' }).click();
    await expect(page.getByRole('heading', { name: 'Shuttle status' })).toBeVisible();
  } finally {
    await unloadViaApi(api, code);
  }
});
