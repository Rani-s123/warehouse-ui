import { APIRequestContext, expect, Page, request } from '@playwright/test';

export type RoleName = 'admin' | 'auditor' | 'technician';

export const API_BASE_URL = (process.env.API_BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

const ENV = {
  admin: ['EVAL_ADMIN_USERNAME', 'EVAL_ADMIN_PASSWORD'],
  auditor: ['EVAL_AUDITOR_USERNAME', 'EVAL_AUDITOR_PASSWORD'],
  technician: ['EVAL_TECHNICIAN_USERNAME', 'EVAL_TECHNICIAN_PASSWORD'],
} as const;

export function credentials(role: RoleName) {
  const [userVar, passVar] = ENV[role];
  const username = process.env[userVar];
  const password = process.env[passVar];
  if (!username || !password) throw new Error(`Set ${userVar} and ${passVar} to run the Playwright suite.`);
  return { username, password };
}

/** Unique, valid pallet number / barcode so repeated runs never collide with earlier data. */
export function uniqueId(prefix: string) {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${stamp}${rand}`;
}

// One API session per demo role per worker: each login costs a password hash (~0.5 s), and no test
// revokes demo-account sessions. Tests about login/logout use the UI form instead.
const tokenCache = new Map<RoleName, string>();

export async function apiLogin(role: RoleName): Promise<{ api: APIRequestContext; token: string }> {
  let token = tokenCache.get(role);
  if (!token) {
    const anon = await request.newContext({ baseURL: API_BASE_URL });
    const res = await anon.post('/api/auth/login/', { data: credentials(role) });
    expect(res.status(), `API login as ${role}`).toBe(200);
    token = (await res.json()).token as string;
    await anon.dispose();
    tokenCache.set(role, token);
  }
  const api = await request.newContext({
    baseURL: API_BASE_URL,
    extraHTTPHeaders: { Authorization: `Token ${token}` },
  });
  return { api, token };
}

/** Real login through the form. */
export async function uiLogin(page: Page, role: RoleName) {
  const { username, password } = credentials(role);
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Warehouse map' })).toBeVisible();
}

/** Faster login for tests that are not about the login form: reuse an API session token. */
export async function sessionLogin(page: Page, token: string, path = '/') {
  await page.addInitScript((t) => window.localStorage.setItem('wms.token', t), token);
  await page.goto(path);
}

interface MapLocation {
  code: string;
  is_transfer: boolean;
  pallet: { id: number; pallet_number: string } | null;
}

export async function getMap(api: APIRequestContext) {
  const res = await api.get('/api/warehouse/map/');
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as { summary: { occupied: number; free: number; capacity: number }; locations: MapLocation[] };
}

/** Returns a free storage location, unloading the last occupied one if the warehouse is full. */
export async function freeLocation(api: APIRequestContext, exclude: string[] = []) {
  const map = await getMap(api);
  const free = map.locations.find((l) => !l.is_transfer && !l.pallet && !exclude.includes(l.code));
  if (free) return free.code;
  const victim = [...map.locations].reverse().find((l) => l.pallet && !exclude.includes(l.code))!;
  await unloadViaApi(api, victim.code);
  return victim.code;
}

export async function loadViaApi(api: APIRequestContext, destination: string, overrides: Record<string, unknown> = {}) {
  const body = {
    pallet_number: uniqueId('E2E'),
    barcode: uniqueId('BC'),
    item_name: 'E2E test item',
    quantity: 5,
    destination,
    ...overrides,
  };
  const res = await api.post('/api/stock/load/', { data: body });
  expect(res.status(), await res.text()).toBe(201);
  return (await res.json()).pallet as { id: number; pallet_number: string; location: string };
}

export async function unloadViaApi(api: APIRequestContext, location: string) {
  const res = await api.post('/api/stock/unload/', { data: { location } });
  expect([200, 409]).toContain(res.status());
}

export function cell(page: Page, code: string) {
  return page.getByTestId(`cell-${code}`);
}
