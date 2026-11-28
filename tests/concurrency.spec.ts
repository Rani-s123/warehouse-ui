import { expect, test } from '@playwright/test';
import { apiLogin, cell, freeLocation, getMap, loadViaApi, sessionLogin, uniqueId, unloadViaApi } from './helpers';

test('two simultaneous loads into the same location: exactly one wins', async () => {
  const { api: tech } = await apiLogin('technician');
  const { api: admin } = await apiLogin('admin');
  const code = await freeLocation(tech);
  const body = () => ({
    pallet_number: uniqueId('RACE'),
    barcode: uniqueId('BC'),
    item_name: 'Race item',
    quantity: 1,
    destination: code,
  });
  try {
    const [a, b] = await Promise.all([
      tech.post('/api/stock/load/', { data: body() }),
      admin.post('/api/stock/load/', { data: body() }),
    ]);
    expect([a.status(), b.status()].sort()).toEqual([201, 409]);
    const loser = a.status() === 409 ? a : b;
    expect((await loser.json()).code).toBe('location_occupied');
    const winner = (await (a.status() === 201 ? a : b).json()).pallet;
    const stored = (await getMap(tech)).locations.find((l) => l.code === code)!;
    expect(stored.pallet?.id).toBe(winner.id);
  } finally {
    await unloadViaApi(tech, code);
  }
});

test('destination taken by another session while the load dialog is open is rejected clearly', async ({ page }) => {
  const { api: tech, token } = await apiLogin('technician');
  const { api: admin } = await apiLogin('admin');
  const code = await freeLocation(tech);
  await sessionLogin(page, token);

  await page.getByRole('button', { name: 'Load pallet', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const myNumber = uniqueId('MINE');
  await dialog.getByTestId('load-pallet-number').fill(myNumber);
  await dialog.getByTestId('load-barcode').fill(uniqueId('BC'));
  await dialog.getByTestId('load-item-name').fill('Too late');
  await dialog.getByTestId('load-quantity').fill('1');
  await dialog.getByTestId('load-destination').selectOption(code);

  const theirs = await loadViaApi(admin, code);
  try {
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByTestId('load-error')).toContainText(`Location ${code} is already occupied`);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByTestId('load-pallet-number')).toHaveValue(myNumber);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(cell(page, code)).toHaveAttribute('aria-label', new RegExp(theirs.pallet_number));
    const pallets = await (await tech.get(`/api/pallets/?status=all&q=${myNumber}`)).json();
    expect(pallets.count).toBe(0);
  } finally {
    await unloadViaApi(admin, code);
  }
});
