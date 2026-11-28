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

test.describe('small phone (360px)', () => {
  test.use({ viewport: { width: 360, height: 780 } });

  test('no page scrolls sideways on a phone and cell labels are not clipped', async ({ page }) => {
    const { token } = await apiLogin('admin');
    await sessionLogin(page, token);
    await expect(cell(page, 'A1')).toBeVisible();

    // Status text must fit inside its cell (it is the non-colour indicator).
    const clipped = await page.locator('[data-testid^="cell-"][data-testid$="-status"]').evaluateAll((els) =>
      els
        .filter((el) => {
          const text = el.getBoundingClientRect();
          const box = el.closest('button')!.getBoundingClientRect();
          return text.right > box.right + 0.5 || text.left < box.left - 0.5;
        })
        .map((el) => el.getAttribute('data-testid')),
    );
    expect(clipped).toEqual([]);

    for (const path of ['/', '/pallets', '/shuttle', '/dashboard', '/users']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(0);
    }
  });
});
