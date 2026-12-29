import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { currentSession } from '../api/client.js';

// The signed-in user, re-checked every minute so an expired session sends the user back to sign in.
export function useSession() {
  const [session, setSession] = useState(() => currentSession());
  useEffect(() => {
    const id = setInterval(() => setSession(currentSession()), 60_000);
    return () => clearInterval(id);
  }, []);
  return session;
}

export const loginPath = (location) => `/admin/login?next=${encodeURIComponent(location.pathname + location.search)}`;

export function RequireAuth({ children }) {
  const session = useSession();
  const location = useLocation();
  if (!session) return <Navigate to={loginPath(location)} replace />;
  return children;
}
