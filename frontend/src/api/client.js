// The app talks to `api` only. Set VITE_API_URL to use the real backend; otherwise the mock runs in the browser.
import { mockApi, ApiError } from './mock/server.js';
import { authApi as mockAuthApi, currentSession } from './mock/auth.js';

export { ApiError };

const BASE = import.meta.env.VITE_API_URL;
export const SHARED = Boolean(BASE); // a real server: every phone sees the same rooms

// The free server sleeps when unused and takes up to a minute to wake. Pages show a note meanwhile.
export const serverStatus = { waking: false, listeners: new Set() };
const setWaking = (v) => {
  if (serverStatus.waking === v) return;
  serverStatus.waking = v;
  serverStatus.listeners.forEach((fn) => fn(v));
};
let pending = 0;

// Demo only: ?net=campus on a room link pretends the phone is on the university Wi-Fi.
const demoNet = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('net') === 'campus' ? 'campus' : null;

async function http(method, path, body) {
  let res;
  pending += 1;
  const slow = setTimeout(() => setWaking(true), 3000);
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(currentSession() ? { Authorization: `Bearer ${currentSession().token}` } : {}),
        ...(demoNet ? { 'X-Demo-Network': demoNet } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ApiError(0, 'network');
  } finally {
    clearTimeout(slow);
    pending -= 1;
    if (res || pending === 0) setWaking(false);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { code, ...extra } = data;
    throw Object.assign(new ApiError(res.status, code || 'error'), extra); // e.g. triesLeft, retryAfter on sign-in
  }
  return data;
}

const httpApi = {
  getRoom: (id) => http('GET', `/rooms/${id}`),
  turnOn: (id) => http('POST', `/rooms/${id}/ac/on`),
  getCommand: (cid) => http('GET', `/commands/${cid}`),
  setTimer: (id, minutes, timerId) => http('PUT', `/rooms/${id}/timer`, { minutes, timerId }),
  cancelTimer: (id, timerId) => http('DELETE', `/rooms/${id}/timer/${timerId}`),
  turnOff: (id, reason, timerId) => http('POST', `/rooms/${id}/ac/off`, { reason, timerId }),
  logRedirect: (fromId, toId) => http('POST', `/rooms/${fromId}/redirect`, { to: toId }),
  report: (id, payload) => http('POST', `/rooms/${id}/reports`, payload),
};

// Back to the demo moment for everyone (shared server), or for this browser (demo without a server).
export const resetDemo = () => (BASE ? http('POST', '/demo/reset') : Promise.resolve({ ok: true }));

export const api = BASE ? httpApi : mockApi;

import { adminApi as mockAdminBase } from './mock/admin.js';
import { pagesApi } from './mock/admin-pages.js';

const mockAdminApi = { ...mockAdminBase, ...pagesApi };

const httpAdminApi = {
  getBuilding: (b) => http('GET', `/admin/buildings/${b}`),
  getRoomDetail: (id) => http('GET', `/admin/rooms/${id}`),
  setOverride: (id, body) => http('PUT', `/admin/rooms/${id}/override`, body),
  clearOverride: (id, body) => http('DELETE', `/admin/rooms/${id}/override`, body),
  getCommand: (cid) => http('GET', `/commands/${cid}`),
  getAlerts: (b) => http('GET', `/admin/buildings/${b}/alerts`),
  resolveAlert: (id, body) => http('POST', `/admin/alerts/${id}/resolve`, body),
  getReport: (b) => http('GET', `/admin/buildings/${b}/report`),
  getSettings: () => http('GET', '/admin/settings'),
  saveSettings: (body) => http('PUT', '/admin/settings', body),
  resetSettings: () => http('DELETE', '/admin/settings'),
};

export const adminApi = BASE ? httpAdminApi : mockAdminApi;

// Admin calls made without a valid session are refused (401) so the page can send the user to sign in.
const guard = (api) => Object.fromEntries(Object.entries(api).map(([k, fn]) => [k, (...a) => {
  if (!currentSession()) return Promise.reject(new ApiError(401, 'signed_out'));
  return fn(...a);
}]));
export const guardedAdminApi = guard(adminApi);

const httpAuthApi = {
  login: (body) => http('POST', '/auth/login', body).then((s) => { sessionStorage.setItem('hawak.session', JSON.stringify(s)); return s; }),
  logout: () => http('POST', '/auth/logout').finally(() => sessionStorage.removeItem('hawak.session')),
};
export const authApi = BASE ? httpAuthApi : mockAuthApi;
export { currentSession };
