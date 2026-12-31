// Route guards. They only decide what to show: the API checks the account and role again on every request.
import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { refreshUser } from '../api/auth';
import useAuth from '../hooks/useAuth';

/** Visitors who are not signed in go to /login, then back to the page they asked for. */
export default function RequireAuth({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const signedIn = Boolean(user);

  // The owner can change permissions while staff are signed in: check again on every page.
  useEffect(() => {
    if (signedIn) refreshUser();
  }, [signedIn, location.pathname]);

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

/** Pages only the owner can open; staff are sent to the dashboard. */
export function RequireOwner({ children }) {
  const { isOwner } = useAuth();
  return isOwner ? children : <Navigate to="/" replace />;
}
