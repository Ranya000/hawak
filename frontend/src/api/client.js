// The app talks to `api` only. Set VITE_API_URL to use the real backend; otherwise the mock runs in the browser.
import { mockApi, ApiError } from './mock/server.js';

export { ApiError };

const BASE = import.meta.env.VITE_API_URL;

async function http(method, path, body) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.code || 'error');
  return data;
}

const httpApi = {
  getRoom: (id) => http('GET', `/rooms/${id}`),
  turnOn: (id) => http('POST', `/rooms/${id}/ac/on`),
  getCommand: (cid) => http('GET', `/commands/${cid}`),
  setTimer: (id, minutes) => http('PUT', `/rooms/${id}/timer`, { minutes }),
  cancelTimer: (id) => http('DELETE', `/rooms/${id}/timer`),
  logRedirect: (fromId, toId) => http('POST', `/rooms/${fromId}/redirect`, { to: toId }),
  report: (id, payload) => http('POST', `/rooms/${id}/reports`, payload),
};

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
