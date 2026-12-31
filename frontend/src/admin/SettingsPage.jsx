import { useEffect, useState } from 'react';
import { guardedAdminApi as adminApi, SHARED } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import AdminShell from './AdminShell.jsx';
import Icon from '../components/Icon.jsx';
import PageState from './PageState.jsx';
import { useLoad } from './useAdmin.js';
import { useSession } from './auth.jsx';

const RULE_FIELDS = [
  ['precoolMinutes', 'min'], ['emptyOffMinutes', 'min'], ['lectureSoonMinutes', 'min'],
  ['idleFreeMinutes', 'min'], ['minTimerMinutes', 'min'], ['maxFill', 'pct'], ['maxSuggestions', 'rooms'],
];
const ENERGY_FIELDS = [['kwPerCooledRoom', 'kw', 0.1], ['sarPerKwh', 'sar', 0.01]];

// maxFill is stored as a fraction and shown as a percentage.
const toForm = (k, v) => (k === 'maxFill' ? Math.round(v * 100) : v);
const fromForm = (k, v) => (k === 'maxFill' ? Number(v) / 100 : Number(v));

function NumberField({ name, unit, value, limits, step = 1, onChange, invalid }) {
  const { t } = useLang();
  const [min, max] = name === 'maxFill' ? limits.map((x) => x * 100) : limits;
  const id = `f-${name}`;
  return (
    <div className="field-row">
      <div className="field-text">
        <label htmlFor={id} className="field-label">{t(`admin.settings.${name}`)}</label>
        <p id={`${id}-h`} className="muted small">{t(`admin.settings.${name}Help`)}</p>
      </div>
      <div className="field-input">
        <input id={id} type="number" inputMode="decimal" className="input-sm num" value={value} min={min} max={max} step={step}
          aria-describedby={`${id}-h${invalid ? ` ${id}-e` : ''}`} aria-invalid={invalid || undefined}
          onChange={(e) => onChange(name, e.target.value)} />
        <span className="unit">{t(`admin.settings.${unit}`)}</span>
        {invalid && <p id={`${id}-e`} className="field-error">{t('admin.settings.range', { min, max })}</p>}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { t } = useLang();
  const state = useLoad(() => adminApi.getSettings(), []);
  const { data } = state;
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState(null); // saved | error | saving
  const session = useSession();
  const canEdit = session?.user.role === 'supervisor';

  useEffect(() => {
    if (!data) return;
    setForm({
      rules: Object.fromEntries(RULE_FIELDS.map(([k]) => [k, toForm(k, data.rules[k])])),
      energy: { kwPerCooledRoom: data.energy.kwPerCooledRoom, sarPerKwh: data.energy.sarPerKwh, baselineFrom: data.energy.baselineFrom },
      caution: data.caution,
    });
  }, [data]);

  const invalid = (k, v) => {
    const lim = data.limits[k];
    if (!lim) return false;
    const n = fromForm(k, v);
    return v === '' || Number.isNaN(n) || n < lim[0] || n > lim[1];
  };
  const set = (group) => (k, v) => { setMsg(null); setForm((f) => ({ ...f, [group]: { ...f[group], [k]: v } })); };
  const anyInvalid = form && [...Object.entries(form.rules), ...ENERGY_FIELDS.map(([k]) => [k, form.energy[k]])].some(([k, v]) => invalid(k, v));

  const submit = async (e) => {
    e.preventDefault();
    if (anyInvalid) return;
    setMsg('saving');
    try {
      await adminApi.saveSettings({
        rules: Object.fromEntries(Object.entries(form.rules).map(([k, v]) => [k, fromForm(k, v)])),
        energy: { kwPerCooledRoom: Number(form.energy.kwPerCooledRoom), sarPerKwh: Number(form.energy.sarPerKwh), baselineFrom: form.energy.baselineFrom },
        caution: form.caution,
      });
      setMsg('saved');
    } catch (err) {
      setMsg(err.status === 403 ? 'forbidden' : 'error');
    }
  };
  const restore = async () => {
    setMsg('saving');
    try {
      await adminApi.resetSettings();
      await state.reload(true);
      setMsg('saved');
    } catch {
      setMsg('error');
    }
  };

  return (
    <PageState {...state}>
      {data && form && (
        <AdminShell>
          <div className="monitor-head">
            <h1 className="admin-h1">{t('admin.settings.title')}</h1>
            <p className="muted small">{t(SHARED ? 'admin.settings.shared' : 'admin.settings.local')}</p>
          </div>
          <form className="settings" onSubmit={submit} noValidate>
            <p className="muted">{t('admin.settings.intro')}</p>
            {!canEdit && <p className="readonly-note" role="note"><Icon name="lock" size={18} />{t('admin.settings.readOnly')}</p>}
            <fieldset className="settings-fields" disabled={!canEdit}>

            <section className="panel-box settings-box" aria-labelledby="caution-h">
              <h2 id="caution-h" className="settings-h">{t('admin.settings.cautionTitle')}</h2>
              <p className="muted small">{t('admin.settings.cautionIntro')}</p>
              <div className="levels" role="radiogroup" aria-labelledby="caution-h">
                {data.cautionLevels.map((lv) => {
                  const r = data.levels[lv] || {};
                  const days = r.wrongTurnOffsPerRoomDay ? Math.max(1, Math.round(1 / r.wrongTurnOffsPerRoomDay)) : null;
                  return (
                    <label key={lv} className={`level${form.caution === lv ? ' is-on' : ''}`}>
                      <input type="radio" name="caution" value={lv} checked={form.caution === lv} onChange={() => { setMsg(null); setForm((f) => ({ ...f, caution: lv })); }} />
                      <span className="level-name">{t(`admin.settings.${lv}`)}{lv === 'balanced' && <span className="chip chip-sm">{t('admin.settings.recommended')}</span>}</span>
                      {r.acTimeSaved != null && <span className="level-big">{t('admin.settings.levelSaved', { n: Math.round(r.acTimeSaved * 100) })}</span>}
                      {days && <span className="muted small">{t('admin.settings.levelWrong', { n: days })}</span>}
                    </label>
                  );
                })}
              </div>
              <p className="muted small">{t('admin.settings.levelNote')}</p>
            </section>

            <section className="panel-box settings-box" aria-labelledby="rules-h">
              <h2 id="rules-h" className="settings-h">{t('admin.settings.rulesTitle')}</h2>
              {RULE_FIELDS.map(([k, unit]) => (
                <NumberField key={k} name={k} unit={unit} value={form.rules[k]} limits={data.limits[k]} onChange={set('rules')} invalid={invalid(k, form.rules[k])} />
              ))}
            </section>

            <section className="panel-box settings-box" aria-labelledby="energy-h">
              <h2 id="energy-h" className="settings-h">{t('admin.settings.energyTitle')}</h2>
              {ENERGY_FIELDS.map(([k, unit, step]) => (
                <NumberField key={k} name={k} unit={unit} step={step} value={form.energy[k]} limits={data.limits[k]} onChange={set('energy')} invalid={invalid(k, form.energy[k])} />
              ))}
              <div className="field-row">
                <div className="field-text">
                  <label htmlFor="f-baselineFrom" className="field-label">{t('admin.settings.baselineFrom')}</label>
                  <p className="muted small">{t('admin.settings.baselineFromHelp')}</p>
                </div>
                <div className="field-input">
                  <input id="f-baselineFrom" type="time" className="input-sm num" value={form.energy.baselineFrom} onChange={(e) => set('energy')('baselineFrom', e.target.value)} />
                </div>
              </div>
            </section>

            </fieldset>
            {canEdit && <div className="settings-foot">
              <button type="submit" className="btn btn-primary btn-sm" disabled={msg === 'saving' || anyInvalid}>{t(msg === 'saving' ? 'admin.settings.saving2' : 'admin.settings.save')}</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={msg === 'saving'} onClick={restore}>{t('admin.settings.reset')}</button>
              <p role="status" className={msg === 'error' || msg === 'forbidden' ? 'field-error' : 'saved-msg'}>
                {msg === 'saved' && t('admin.settings.saved')}
                {msg === 'error' && t('admin.settings.error')}
                {msg === 'forbidden' && t('admin.settings.readOnly')}
              </p>
            </div>}
          </form>
        </AdminShell>
      )}
    </PageState>
  );
}
