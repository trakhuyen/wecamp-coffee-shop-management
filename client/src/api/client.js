// Single place that decides mock vs real backend, and unwraps the standard response envelope
// (docs/PROJECT_CONTEXT.md §6):
//   success: { success: true, data, meta }
//   error:   { success: false, error: { code, message, details? } }
// Pages never call fetch directly: they use ./items, ./movements, ./dashboard, ./masterData.

export const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
export const AUTH_TOKEN_KEY = 'freshbrew-auth-token';
export const UNAUTHORIZED = 'freshbrew:unauthorized';
// Backend list endpoints accept at most limit=100 (see server item/movement schemas).
export const MAX_LIST_LIMIT = 100;
const BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5000/api/v1').replace(/\/$/, '');

export class ApiError extends Error {
  /**
   * @param {string} message  human readable message (shown in toasts)
   * @param {number} status   HTTP status (0 when the server could not be reached)
   * @param {string} code     error.code from the API, e.g. VALIDATION_ERROR, DUPLICATE_SKU, NOT_FOUND
   * @param {object} fields   field errors for forms, e.g. { sku: 'SKU already exists' }
   */
  constructor(message, status = 0, code = 'UNKNOWN', fields = undefined) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

// Joi-style details can come as an array ([{ path: ['name'], message }]) or as an object ({ name: '...' }).
function toFieldErrors(details) {
  if (!details) return undefined;
  if (Array.isArray(details)) {
    const out = {};
    details.forEach((d) => {
      const key = Array.isArray(d.path) ? d.path[0] : d.field ?? d.path ?? d.context?.key;
      if (key && !out[key]) out[key] = d.message;
    });
    return Object.keys(out).length ? out : undefined;
  }
  return typeof details === 'object' ? details : undefined;
}

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, v);
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

/** Returns { data, meta } from the envelope. Throws ApiError on any error response. */
export async function http(method, path, { params, body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}${toQuery(params)}`, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0, 'NETWORK_ERROR');
  }
  const json = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    const err = json?.error ?? {};
    if (err.code === 'UNAUTHORIZED') window.dispatchEvent(new Event(UNAUTHORIZED));
    throw new ApiError(err.message || `Request failed (${res.status})`, res.status, err.code, toFieldErrors(err.details));
  }
  if (json && Object.prototype.hasOwnProperty.call(json, 'data')) return { data: json.data, meta: json.meta ?? {} };
  return { data: json, meta: {} };
}

/** Normalises a list response into { rows, total, page, limit, pages }. */
export function toPage({ data, meta }, fallback = {}) {
  const rows = Array.isArray(data) ? data : data?.items ?? data?.rows ?? [];
  const limit = Number(meta?.limit ?? fallback.limit ?? rows.length) || rows.length || 1;
  const total = Number(meta?.total ?? meta?.totalItems ?? rows.length);
  const page = Number(meta?.page ?? fallback.page ?? 1);
  return { rows, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}
