// Fake accounts for VITE_USE_MOCK=true. Kept in localStorage like the other mock data.
// Reset: localStorage.removeItem('freshbrew-mock-accounts') then refresh.
// Sign-up stays open here so the page can be tried; the real API closes it once the shop has an owner.
import { ApiError } from '../client';

const STORAGE_KEY = 'freshbrew-mock-accounts';
const DEMO = [
  { id: '16000000-0000-4000-8000-000000000001', fullName: 'FreshBrew Owner', email: 'owner@freshbrew.local', role: 'OWNER', password: 'FreshBrewOwner123!' },
  { id: '16000000-0000-4000-8000-000000000002', fullName: 'FreshBrew Staff', email: 'staff@freshbrew.local', role: 'STAFF', password: 'FreshBrewStaff123!' },
].map((u) => ({ ...u, isActive: true, createdAt: '2026-12-01T00:00:00.000Z' }));

const wait = () => new Promise((r) => setTimeout(r, 120));
const normalise = (email) => String(email ?? '').trim().toLowerCase();
const publicUser = ({ id, fullName, email, role, canEditInventory }) => ({
  id, fullName, email, role, canEditInventory: role === 'OWNER' || Boolean(canEditInventory),
});
const staffRow = (u) => ({ ...publicUser(u), isActive: u.isActive, createdAt: u.createdAt });
const session = (u) => ({ token: `mock-jwt-${u.id}`, user: publicUser(u) });

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? DEMO;
  } catch {
    return DEMO;
  }
}
const save = (users) => localStorage.setItem(STORAGE_KEY, JSON.stringify(users));

// People may type a password they use elsewhere, so new ones are never stored as plain text.
async function digest(password) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`freshbrew-mock:${password}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const matches = async (user, password) => (user.password ? user.password === password : user.passwordHash === (await digest(password)));

async function add({ fullName, email, password, canEditInventory = false }, role) {
  const users = load();
  if (users.some((u) => u.email === normalise(email))) throw new ApiError('This email is already in use', 409, 'EMAIL_TAKEN');
  const user = {
    id: crypto.randomUUID(), fullName, email: normalise(email), role, canEditInventory, isActive: true,
    createdAt: new Date().toISOString(), passwordHash: await digest(password),
  };
  save([...users, user]);
  return user;
}

export const mockAccounts = {
  async login({ email, password }) {
    await wait();
    const user = load().find((u) => u.email === normalise(email));
    if (!user || !(await matches(user, password))) throw new ApiError('Email or password is incorrect', 401, 'INVALID_CREDENTIALS');
    if (!user.isActive) throw new ApiError('This account is disabled', 403, 'ACCOUNT_DISABLED');
    return session(user);
  },
  async me(id) {
    await wait();
    const user = load().find((u) => u.id === id);
    if (!user?.isActive) throw new ApiError('Invalid or expired token', 401, 'UNAUTHORIZED');
    return publicUser(user);
  },
  async signupStatus() {
    await wait();
    return { open: true };
  },
  async register(body) {
    await wait();
    return session(await add(body, 'OWNER'));
  },
  async listStaff() {
    await wait();
    return load().filter((u) => u.role === 'STAFF').map(staffRow);
  },
  async createStaff(body) {
    await wait();
    return staffRow(await add(body, 'STAFF'));
  },
  async updateStaff(id, { fullName, isActive, password, canEditInventory }) {
    await wait();
    const users = load();
    const user = users.find((u) => u.id === id && u.role === 'STAFF');
    if (!user) throw new ApiError('Staff account not found', 404, 'NOT_FOUND');
    if (fullName !== undefined) user.fullName = fullName;
    if (isActive !== undefined) user.isActive = isActive;
    if (canEditInventory !== undefined) user.canEditInventory = canEditInventory;
    if (password) {
      user.passwordHash = await digest(password);
      delete user.password;
    }
    save(users);
    return staffRow(user);
  },
};
