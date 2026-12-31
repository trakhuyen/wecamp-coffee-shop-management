import { AUTH_TOKEN_KEY, UNAUTHORIZED, USE_MOCK, http } from './client';
import { mockAccounts } from './mock/accounts';

const AUTH_USER_KEY = 'freshbrew-auth-user';
const AUTH_EVENT = 'freshbrew-auth-change';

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

function startSession({ token, user }) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
  notifyAuthChange();
  return { token, user };
}

const call = async (mock, method, path, body) => (USE_MOCK ? mock() : (await http(method, path, { body })).data);

export const login = async (body) => startSession(await call(() => mockAccounts.login(body), 'POST', '/auth/login', body));

/** { open }: false once the shop has an owner. */
export const getSignupStatus = () => call(() => mockAccounts.signupStatus(), 'GET', '/auth/signup-status');

/** Creates the owner account and signs it in. body: { fullName, email, password } */
export const register = async (body) => startSession(await call(() => mockAccounts.register(body), 'POST', '/auth/register', body));

/** Reloads the signed-in user, so a changed permission shows up without a new login. */
export async function refreshUser() {
  const { token, user } = getStoredAuth();
  if (!user) return;
  try {
    const fresh = JSON.stringify(await call(() => mockAccounts.me(user.id), 'GET', '/auth/me'));
    // Skip if someone signed out or switched account while this was loading.
    if (getStoredAuth().token !== token || localStorage.getItem(AUTH_USER_KEY) === fresh) return;
    localStorage.setItem(AUTH_USER_KEY, fresh);
    notifyAuthChange();
  } catch (err) {
    // 401 from the API already signs out in http(); the mock does it here. Anything else: keep what we have.
    if (USE_MOCK && err.status === 401) logout();
  }
}

// Owner only: staff accounts, { id, fullName, email, role, canEditInventory, isActive, createdAt }.
export const listStaff = () => call(() => mockAccounts.listStaff(), 'GET', '/auth/staff');
export const createStaff = (body) => call(() => mockAccounts.createStaff(body), 'POST', '/auth/staff', body);
/** body: any of { fullName }, { isActive } to lock / unlock, { password }, { canEditInventory }. */
export const updateStaff = (id, body) => call(() => mockAccounts.updateStaff(id, body), 'PATCH', `/auth/staff/${id}`, body);

export function logout() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  notifyAuthChange();
}

// The API no longer accepts the token (expired, or the account was locked): back to the login page.
if (typeof window !== 'undefined') window.addEventListener(UNAUTHORIZED, logout);
