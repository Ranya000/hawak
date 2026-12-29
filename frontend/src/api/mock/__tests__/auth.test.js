import '../../../test/storage.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { authApi, currentSession, requireRole, MAX_TRIES } from '../auth.js';

const PASS = 'Hawak@2026';

describe('sign-in', () => {
  beforeEach(() => authApi.logout());

  it('signs in with the right password and keeps the role', async () => {
    const s = await authApi.login({ username: ' Supervisor ', password: PASS });
    expect(s.user).toEqual({ username: 'supervisor', role: 'supervisor' });
    expect(currentSession().token).toBe(s.token);
    expect(requireRole('supervisor').role).toBe('supervisor');
  });

  it('refuses a wrong password without saying which part was wrong', async () => {
    await expect(authApi.login({ username: 'tech', password: 'nope' })).rejects.toMatchObject({ status: 401, code: 'bad_credentials' });
    await expect(authApi.login({ username: 'nobody', password: PASS })).rejects.toMatchObject({ status: 401, code: 'bad_credentials' });
    expect(currentSession()).toBeNull();
  });

  it('pauses sign-in after too many wrong tries', async () => {
    await authApi.login({ username: 'tech', password: PASS }); // a good sign-in clears earlier wrong tries
    const now = 1_000_000;
    for (let i = 0; i < MAX_TRIES - 1; i++) await expect(authApi.login({ username: 'tech', password: 'x' }, now)).rejects.toMatchObject({ code: 'bad_credentials' });
    await expect(authApi.login({ username: 'tech', password: 'x' }, now)).rejects.toMatchObject({ code: 'locked' });
    await expect(authApi.login({ username: 'tech', password: PASS }, now + 1000)).rejects.toMatchObject({ status: 429 });
    await expect(authApi.login({ username: 'tech', password: PASS }, now + 61_000)).resolves.toMatchObject({ user: { role: 'technician' } });
  });

  it('lets only the supervisor change settings, and expires sessions', async () => {
    const s = await authApi.login({ username: 'tech', password: PASS });
    expect(() => requireRole('supervisor')).toThrow(expect.objectContaining({ status: 403 }));
    expect(currentSession(s.expiresAt + 1)).toBeNull();
    expect(() => requireRole()).toThrow(expect.objectContaining({ status: 401 }));
  });
});
