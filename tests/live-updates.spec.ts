import { expect, test } from '@playwright/test';
import { apiLogin, cell, freeLocation, loadViaApi, sessionLogin, unloadViaApi } from './helpers';

// Requirement: changes made in another session appear within five seconds.
const WITHIN_FIVE_SECONDS = { timeout: 5_000 };

test('map reflects another session’s load and unload within five seconds', async ({ page }) => {
  const { token } = await apiLogin('auditor');
  const { api: other } = await apiLogin('technician');
  const code = await freeLocation(other);

  await sessionLogin(page, token);
  await expect(cell(page, code)).toHaveAttribute('data-state', 'free');

  const pallet = await loadViaApi(other, code);
  try {
    await expect(cell(page, code)).toHaveAttribute('data-state', 'occupied', WITHIN_FIVE_SECONDS);
    await expect(cell(page, code)).toHaveAttribute('aria-label', new RegExp(pallet.pallet_number), WITHIN_FIVE_SECONDS);
  } finally {
    await unloadViaApi(other, code);
  }
  await expect(cell(page, code)).toHaveAttribute('data-state', 'free', WITHIN_FIVE_SECONDS);
});
