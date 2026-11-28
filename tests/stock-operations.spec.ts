import { expect, test } from '@playwright/test';
import { apiLogin, cell, freeLocation, getMap, loadViaApi, sessionLogin, uniqueId, unloadViaApi } from './helpers';

test.describe('technician load and unload', () => {
  test('loads a pallet through the dialog and unloads it again', async ({ page }) => {
    const { api, token } = await apiLogin('technician');
    const code = await freeLocation(api);
    const palletNumber = uniqueId('PLT');
    const barcode = uniqueId('BC');
    const before = await getMap(api);

    await sessionLogin(page, token);
    await expect(cell(page, code)).toHaveAttribute('data-state', 'free');
    await expect(page.getByTestId(`cell-${code}-status`)).toHaveText('Free');

    await page.getByRole('button', { name: 'Load pallet', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByTestId('load-pallet-number').fill(palletNumber);
    await dialog.getByTestId('load-barcode').fill(barcode);
    await dialog.getByTestId('load-item-name').fill('Playwright widgets');
    await dialog.getByTestId('load-quantity').fill('42');
    await dialog.getByTestId('load-destination').selectOption(code);
    await dialog.getByRole('button', { name: 'Load pallet' }).click();

    await expect(page.getByTestId('notice')).toContainText(`Pallet ${palletNumber} loaded at A1 and moved to ${code}`);
    await expect(dialog).toBeHidden();
    await expect(cell(page, code)).toHaveAttribute('data-state', 'occupied');
    await expect(page.getByTestId(`cell-${code}-status`)).toHaveText('Occupied');
    await expect(page.getByTestId('detail-pallet-number')).toHaveText(palletNumber);
    await expect(page.getByTestId('detail-barcode')).toHaveText(barcode);
    await expect(page.getByTestId('detail-quantity')).toHaveText('42');
    await expect(page.getByTestId('summary-occupied')).toHaveText(`Occupied ${before.summary.occupied + 1}`);

    // Persisted on the server, not only in the browser.
    const stored = (await getMap(api)).locations.find((l) => l.code === code)!;
    expect(stored.pallet?.pallet_number).toBe(palletNumber);

    await page.getByRole('button', { name: 'Unload to A1' }).click();
    await page.getByRole('button', { name: 'Confirm unload' }).click();
    await expect(page.getByTestId('notice')).toContainText(`Pallet ${palletNumber} returned from ${code} to A1`);
    await expect(cell(page, code)).toHaveAttribute('data-state', 'free');

    const res = await api.get(`/api/pallets/?status=unloaded&q=${palletNumber}`);
    const unloaded = (await res.json()).results;
    expect(unloaded).toHaveLength(1);
    expect(unloaded[0].unloaded_by).toBeTruthy();
    expect((await getMap(api)).locations.find((l) => l.code === code)!.pallet).toBeNull();
  });

  test('shows client-side validation errors and does not submit', async ({ page }) => {
    const { api, token } = await apiLogin('technician');
    const before = await getMap(api);
    await sessionLogin(page, token);
    await page.getByRole('button', { name: 'Load pallet', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByTestId('load-pallet-number').fill('bad number!');
    await dialog.getByTestId('load-barcode').fill('a b');
    await dialog.getByTestId('load-quantity').fill('0');
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByTestId('load-error')).toContainText('Please correct the highlighted fields');
    await expect(dialog.getByText('Whole number from 1 to 100000.')).toBeVisible();
    await expect(dialog.getByText('Choose a free storage location.')).toBeVisible();
    await expect(dialog).toBeVisible();
    expect((await getMap(api)).summary.occupied).toBe(before.summary.occupied);
  });

  test('server rejects a duplicate pallet number and the UI explains why', async ({ page }) => {
    const { api, token } = await apiLogin('technician');
    const first = await freeLocation(api);
    const existing = await loadViaApi(api, first);
    const second = await freeLocation(api, [first]);
    try {
      const before = await getMap(api);
      await sessionLogin(page, token);
      await page.getByRole('button', { name: 'Load pallet', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByTestId('load-pallet-number').fill(existing.pallet_number);
      await dialog.getByTestId('load-barcode').fill(uniqueId('BC'));
      await dialog.getByTestId('load-item-name').fill('Duplicate attempt');
      await dialog.getByTestId('load-quantity').fill('3');
      await dialog.getByTestId('load-destination').selectOption(second);
      await dialog.getByRole('button', { name: 'Load pallet' }).click();

      await expect(dialog.getByTestId('load-error')).toContainText(
        `Pallet number ${existing.pallet_number} is already in the warehouse`,
      );
      await expect(dialog).toBeVisible();
      const after = await getMap(api);
      expect(after.summary.occupied).toBe(before.summary.occupied);
      expect(after.locations.find((l) => l.code === second)!.pallet).toBeNull();
    } finally {
      await unloadViaApi(api, first);
    }
  });

  test('unloading a pallet that another session already removed fails safely', async ({ page }) => {
    const { api: tech, token } = await apiLogin('technician');
    const { api: admin } = await apiLogin('admin');
    const code = await freeLocation(tech);
    const pallet = await loadViaApi(tech, code);

    await sessionLogin(page, token);
    await cell(page, code).click();
    await expect(page.getByTestId('detail-pallet-number')).toHaveText(pallet.pallet_number);
    await page.getByRole('button', { name: 'Unload to A1' }).click();
    await expect(page.getByRole('button', { name: 'Confirm unload' })).toBeVisible();

    // Another user unloads it, and someone else loads a new pallet into the same slot.
    await unloadViaApi(admin, code);
    const replacement = await loadViaApi(admin, code);
    try {
      await page.getByRole('button', { name: 'Confirm unload' }).click();
      await expect(page.getByTestId('notice')).toContainText('changed since you opened it');
      // The replacement pallet was NOT unloaded by the stale request.
      const stored = (await getMap(tech)).locations.find((l) => l.code === code)!;
      expect(stored.pallet?.id).toBe(replacement.id);
    } finally {
      await unloadViaApi(admin, code);
    }
  });
});
