// Demo sign-in for the maintenance dashboard.
// Only password hashes are stored here. In the prototype the check runs in the browser, so it shows
// how sign-in works but does not protect anything: in the university the server checks the password
// (or the university account) and the browser never sees the hash.
import { ApiError, OFFLINE } from './state.js';

// Sign-in does not wait for the AI service, unlike the room data.
async function respond(fn) {
  await new Promise((r) => setTimeout(r, 300));
  if (OFFLINE) throw new ApiError(0, 'network');
  return fn();
}

const ACCOUNTS = {
  supervisor: { role: 'supervisor', hash: 'cb9b8b14ee74fa48cfb3ad9dd82ab685a963220d36cbc66b49ffa6441f91ec6a' },
  tech: { role: 'technician', hash: '8be2262e387f33ac94748b7c8876a894905cc7d30e97a330243ce1d19f3f1ac7' },
};
export const MAX_TRIES = 5;
export const LOCK_MS = 60_000;
export const SESSION_MS = 8 * 60 * 60 * 1000;
const KEY = 'hawak.session';
const tries = new Map(); // username (and, on the server, the address) -> { count, lockedUntil }
// The server counts wrong passwords per address, so a stranger cannot lock the account for everyone.
let scope = () => '';
export const setTriesScope = (fn) => { scope = fn; };

async function sha256(text) {
  if (!globalThis.crypto?.subtle) throw new ApiError(500, 'insecure_context');
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Where the session is kept: this tab's sessionStorage in the browser demo. The server (server/) keeps
// sessions itself and tells this module which one belongs to the request being handled.
let custom = null;
export const setSessionStore = (s) => { custom = s; };
const store = () => custom || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);

export function currentSession(now = Date.now()) {
  try {
    const s = JSON.parse(store()?.getItem(KEY) || 'null');
    if (!s || s.expiresAt <= now) { store()?.removeItem(KEY); return null; }
    return s;
  } catch {
    return null;
  }
}

export function requireRole(role) {
  const s = currentSession();
  if (!s) throw new ApiError(401, 'signed_out');
  if (role && s.user.role !== role) throw new ApiError(403, 'forbidden');
  return s.user;
}

export const authApi = {
  login: ({ username, password }, now = Date.now()) =>
    respond(async () => {
      const name = String(username || '').trim().toLowerCase();
      const tkey = `${scope()}|${name}`;
      const t = tries.get(tkey) || { count: 0, lockedUntil: 0 };
      if (t.lockedUntil > now) throw Object.assign(new ApiError(429, 'locked'), { retryAfter: Math.ceil((t.lockedUntil - now) / 1000) });
      const account = ACCOUNTS[name];
      const ok = account && (await sha256(`hawak:${name}:${password || ''}`)) === account.hash;
      if (!ok) {
        t.count += 1;
        if (t.count >= MAX_TRIES) Object.assign(t, { count: 0, lockedUntil: now + LOCK_MS });
        tries.set(tkey, t);
        throw Object.assign(new ApiError(401, t.lockedUntil > now ? 'locked' : 'bad_credentials'), { triesLeft: MAX_TRIES - t.count, retryAfter: Math.ceil(LOCK_MS / 1000) });
      }
      tries.delete(tkey);
      const session = { token: globalThis.crypto.randomUUID(), user: { username: name, role: account.role }, expiresAt: now + SESSION_MS };
      store()?.setItem(KEY, JSON.stringify(session));
      return session;
    }),
  logout: () => {
    store()?.removeItem(KEY);
    return Promise.resolve({ ok: true });
  },
};
