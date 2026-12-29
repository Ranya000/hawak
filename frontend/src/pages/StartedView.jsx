import { useId, useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import Button from '../components/Button.jsx';

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const PRESETS = [
  { key: 'none', minutes: null, label: 'timer.none' },
  { key: '30', minutes: 30, label: 'timer.m30' },
  { key: '60', minutes: 60, label: 'timer.h1' },
  { key: '120', minutes: 120, label: 'timer.h2' },
  { key: 'custom', minutes: null, label: 'timer.custom' },
];

export default function StartedView({ view }) {
  const { t, fmt } = useLang();
  const inputId = useId();
  const helpId = useId();
  const roomId = view.room.id;
  const min = view.rules.minTimerMinutes;
  const max = toMin(view.building.hours.close) - toMin(view.now);
  const alone = (view.unit ? view.unit.people : view.occupancy.estimated) <= 1;

  const [choice, setChoice] = useState(view.timer ? 'set' : 'none');
  const [custom, setCustom] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [timer, setTimer] = useState(view.timer);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const presets = PRESETS.filter((p) => p.minutes === null || p.minutes <= max);

  async function apply(minutes) {
    setBusy(true);
    setFailed(false);
    try {
      const res = minutes === null ? await api.cancelTimer(roomId) : await api.setTimer(roomId, minutes);
      setTimer(res.timer);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function pick(p) {
    setChoice(p.key);
    setFieldError(null);
    if (p.key === 'custom') return;
    apply(p.minutes);
  }

  function submitCustom(e) {
    e.preventDefault();
    const n = Number(custom);
    if (!custom.trim() || !Number.isInteger(n)) return setFieldError(t('timer.errNumber'));
    if (n < min) return setFieldError(t('timer.errMin', { min }));
    if (n > max) return setFieldError(t('timer.errMax', { max }));
    setFieldError(null);
    apply(n);
  }

  return (
    <div className="center" role="status" aria-live="polite">
      <span className="center-badge tone-on"><Icon name="check" size={32} /></span>
      <h1 className="center-title">{t(view.control === 'wing' ? 'started.titleWing' : 'started.title')}</h1>
      <p className="muted">{t('loc.room', { code: view.room.code })}</p>
      <p className="pill-note">{t(view.control === 'wing' ? 'started.autoOffWing' : 'started.autoOff', { mins: t('minutes', { n: view.rules.emptyOffMinutes }) })}</p>
      {view.control === 'wing' && <p className="muted small">{t('wing.startedRooms', { codes: view.unit.codes.join('، ') })}</p>}

      {alone ? (
        <section className="timer" aria-labelledby={`${inputId}-t`}>
          <h2 id={`${inputId}-t`} className="section-title">{t('timer.title')}</h2>
          <div className="chips" role="group" aria-label={t('timer.title')}>
            {presets.map((p) => (
              <button
                key={p.key}
                type="button"
                className={`chip${choice === p.key ? ' is-on' : ''}`}
                aria-pressed={choice === p.key}
                disabled={busy}
                onClick={() => pick(p)}
              >
                {t(p.label)}
              </button>
            ))}
          </div>

          {choice === 'custom' && (
            <form className="custom-timer" onSubmit={submitCustom} noValidate>
              <label htmlFor={inputId} className="field-label">{t('timer.customLabel')}</label>
              <div className="custom-row">
                <input
                  id={inputId}
                  className={`input${fieldError ? ' has-error' : ''}`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={custom}
                  onChange={(e) => setCustom(e.target.value.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={helpId}
                />
                <Button type="submit" block={false} busy={busy}>{t('actions.confirm')}</Button>
              </div>
              <p id={helpId} className={fieldError ? 'field-error' : 'field-help'}>
                {fieldError || t('timer.customHelp', { min, max })}
              </p>
            </form>
          )}

          {timer && (
            <p className="timer-set">
              <Icon name="timer" size={18} /> {t('timer.set', { time: fmt.time(timer.endsAt) })}
            </p>
          )}
          {failed && <p className="field-error">{t('errors.generic')}</p>}
          <p className="muted small">{t('timer.cancelledNote')}</p>
        </section>
      ) : (
        <p className="muted small">{t(view.control === 'wing' ? 'timer.notAloneWing' : 'timer.notAlone')}</p>
      )}
    </div>
  );
}
