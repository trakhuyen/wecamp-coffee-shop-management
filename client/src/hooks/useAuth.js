import { useEffect, useState } from 'react';
import { getStoredAuth, subscribeAuth } from '../api/auth';

/** Current { token, user, isOwner, canEditInventory }; updates on sign in / sign out, including from another tab. */
export default function useAuth() {
  const [auth, setAuth] = useState(() => getStoredAuth());
  useEffect(() => subscribeAuth(() => setAuth(getStoredAuth())), []);
  const isOwner = auth.user?.role === 'OWNER';
  return { ...auth, isOwner, canEditInventory: isOwner || Boolean(auth.user?.canEditInventory) };
}
