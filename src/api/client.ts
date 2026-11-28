declare const __API_BASE_URL__: string;

export const API_BASE_URL = __API_BASE_URL__;
const TOKEN_KEY = 'wms.token';

let token: string | null = readToken();
let onUnauthorized: (() => void) | null = null;

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getToken() {
  return token;
}

export function setToken(value: string | null) {
  token = value;
  try {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage unavailable (private mode): the session lives in memory only.
  }
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public field?: string | null,
    public fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

function toApiError(status: number, data: unknown): ApiError {
  if (data && typeof data === 'object') {
    const body = data as Record<string, unknown>;
    if (typeof body.detail === 'string') {
      const fieldErrors: Record<string, string> = {};
      if (typeof body.field === 'string') fieldErrors[body.field] = body.detail;
      return new ApiError(body.detail, status, body.code as string | undefined, body.field as string | null, fieldErrors);
    }
    const fieldErrors: Record<string, string> = {};
    for (const [key, value] of Object.entries(body)) {
      fieldErrors[key] = Array.isArray(value) ? String(value[0]) : String(value);
    }
    const first = Object.entries(fieldErrors)[0];
    const message = first
      ? first[0] === 'non_field_errors'
        ? first[1]
        : 'Please correct the highlighted fields.'
      : `Request failed (${status}).`;
    return new ApiError(message, status, 'validation', null, fieldErrors);
  }
  return new ApiError(`Request failed (${status}).`, status);
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Token ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, 'network');
  }

  if (response.status === 204) return undefined as T;
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    throw toApiError(response.status, data);
  }
  return data as T;
}
