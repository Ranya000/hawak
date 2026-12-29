import '../../../test/storage.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { pagesApi } from '../admin-pages.js';
import { RULES } from '../config.js';
import { reset } from '../settings.js';
import { authApi } from '../auth.js';

describe('admin pages', () => {
  beforeEach(async () => { reset(); await authApi.login({ username: 'supervisor', password: 'Hawak@2026' }); });

  it('lists alerts and resolves one with a note', async () => {
    const before = await pagesApi.getAlerts(6);
    expect(before.counts.open).toBe(3);
    const nd = before.alerts.find((a) => a.type === 'no_data');
    expect(nd.detail.fallbackUntil).toBe('11:05');
    await pagesApi.resolveAlert(nd.id, { by: 'م. الصيانة', note: 'أعدنا تشغيل النقطة' });
    const after = await pagesApi.getAlerts(6);
    expect(after.counts).toEqual({ open: 2, resolved: 1 });
    expect(after.alerts.at(-1)).toMatchObject({ resolved: true, resolvedNote: 'أعدنا تشغيل النقطة' });
    await expect(pagesApi.resolveAlert(nd.id, {})).rejects.toMatchObject({ status: 409 });
  });

  it('reports the day per room and per hour', async () => {
    const r = await pagesApi.getReport(6);
    expect(r.rooms).toHaveLength(32);
    expect(r.hourly.map((h) => h.hour)).toEqual(['07:00', '08:00', '09:00']);
    expect(r.totals.acMinutes).toBeLessThan(r.totals.baselineMinutes);
    const a01 = r.rooms.find((x) => x.code === '2A01');
    expect(a01.lectureMinutes).toBeGreaterThan(90);
    expect(r.unused).toContain('2B02');
  });

  it('saves settings within limits and rejects others', async () => {
    await pagesApi.saveSettings({ rules: { emptyOffMinutes: 15 }, caution: 'cautious' });
    expect(RULES.emptyOffMinutes).toBe(15);
    expect((await pagesApi.getSettings()).caution).toBe('cautious');
    await expect(pagesApi.saveSettings({ rules: { emptyOffMinutes: 2 } })).rejects.toMatchObject({ status: 422 });
    await pagesApi.resetSettings();
    expect(RULES.emptyOffMinutes).toBe(10);
  });

  it('refuses settings changes from a technician', async () => {
    await authApi.login({ username: 'tech', password: 'Hawak@2026' });
    await expect(pagesApi.saveSettings({ rules: { emptyOffMinutes: 15 } })).rejects.toMatchObject({ status: 403 });
    expect(RULES.emptyOffMinutes).toBe(10);
  });
});
