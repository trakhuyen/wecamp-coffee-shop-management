import { AUTH_TOKEN_KEY, ApiError, USE_MOCK, http } from './client';

const AUTH_USER_KEY = 'freshbrew-auth-user';
const AUTH_EVENT = 'freshbrew-auth-change';

const DEMO_USERS = [
  {
    id: '16000000-0000-4000-8000-000000000001',
    fullName: 'FreshBrew Owner',
    email: 'owner@freshbrew.local',
    role: 'OWNER',
    password: 'FreshBrewOwner123!',
  },
  {
    id: '16000000-0000-4000-8000-000000000002',
    fullName: 'FreshBrew Staff',
    email: 'staff@freshbrew.local',
    role: 'STAFF',
    password: 'FreshBrewStaff123!',
  },
];

function notifyAuthChange() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EVENT));
}

export function getStoredAuth() {
  if (typeof localStorage === 'undefined') return { token: null, user: null };
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (!token) return { token: null, user: null };
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return { token, user: raw ? JSON.parse(raw) : null };
  } catch {
    return { token, user: null };
  }
}

export function subscribeAuth(listener) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(AUTH_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(AUTH_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export async function login({ email, password }) {
  let payload;
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 120));
    const normalised = String(email ?? '').trim().toLowerCase();
    const found = DEMO_USERS.find((u) => u.email === normalised && u.password === password);
    if (!found) throw new ApiError('Email or password is incorrect', 401, 'INVALID_CREDENTIALS');
    payload = {
      token: `mock-jwt-${found.role.toLowerCase()}`,
      user: { id: found.id, fullName: found.fullName, email: found.email, role: found.role },
    };
  } else {
    const res = await http('POST', '/auth/login', { body: { email, password } });
    payload = res.data;
  }

  localStorage.setItem(AUTH_TOKEN_KEY, payload.token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(payload.user));
  notifyAuthChange();
  return payload;
}

export function logout() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  notifyAuthChange();
}
