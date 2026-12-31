import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import Button from '../components/Button.jsx';
import { DEMO } from './DemoPicker.jsx';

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

// This phone remembers its own timer for each room, so opening the page again (or reloading it)
// shows that timer instead of adding a second one, which would count the same student twice.
const KEY = (roomId) => `hawak.timer.${roomId}`;
const local = () => (typeof localStorage !== 'undefined' ? localStorage : null);
export function savedTimer(roomId) {
  try { return JSON.parse(local()?.getItem(KEY(roomId)) || 'null'); } catch { return null; }
}
function remember(roomId, timer) {
  try { timer ? local()?.setItem(KEY(roomId), JSON.stringify(timer)) : local()?.removeItem(KEY(roomId)); } catch { /* private mode */ }
}

// Minutes on the demo clock, which starts at view.now when the page opens and runs in real time.
// The demo can jump ahead (`skip`) so the reminder and the turn-off can be shown without waiting.
function useClock(start, running) {
  const t0 = useRef(Date.now());
  const [skip, setSkip] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return { now: toMin(start) + (Date.now() - t0.current) / 60000 + skip, jump: (mins) => setSkip((s) => s + mins) };
}

// After a student turns the AC on (or, with `joined`, scans a room that is already on), they can set
// their own timer. It counts them in the room, and the AC does not turn off before it ends.
export default function StartedView({ view, joined = false, onTurnOnAgain }) {
  const { t, fmt } = useLang();
  const inputId = useId();
  const helpId = useId();
  const roomId = view.room.id;
  const min = view.rules.minTimerMinutes;
  const max = toMin(view.building.hours.close) - toMin(view.now);

  const [choice, setChoice] = useState(() => (savedTimer(roomId) ? 'set' : null));
  const [custom, setCustom] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [timer, setTimerState] = useState(() => savedTimer(roomId)); // this student's own timer
  const setTimer = (x) => { remember(roomId, x); setTimerState(x); };
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const presets = PRESETS.filter((p) => p.minutes === null || p.minutes <= max);

  // Reminder before the timer ends, then the AC turns off.
  const warn = view.rules.timerWarnMinutes;
  const [off, setOff] = useState(null); // null | { reason, state }
  const clock = useClock(view.now, Boolean(timer) && !off);
  const left = timer ? toMin(timer.endsAt) - clock.now : null;
  const warning = timer && !off && left > 0 && left <= warn;
  const headroom = toMin(view.building.hours.close) - toMin(timer ? timer.endsAt : view.now);
  const offStarted = useRef(false);

  async function turnOff(reason) {
    if (offStarted.current) return;
    offStarted.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const res = await api.turnOff(roomId, reason, timer?.id);
      setTimer(null);
      setOff({ reason, state: res.ac.state, stays: res.stays });
    } catch (e) {
      if (e.status === 409) {
        // The timer had already ended on the server, or the AC was turned off meanwhile: show what is true now.
        setTimer(null);
        const room = await api.getRoom(roomId).catch(() => null);
        setOff({ reason, state: room?.ac.state || 'off', stays: room?.ac.state === 'on' ? 'others' : null });
        return;
      }
      offStarted.current = false;
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (timer && !off && left <= 0) turnOff('timer');
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Draw attention when the reminder appears: vibrate where the phone allows it, and bring it into view.
  const warnRef = useRef(null);
  useEffect(() => {
    if (!warning) return;
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    warnRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [warning]);

  async function extend(extra) {
    await apply(timer.minutes + extra);
    setChoice('set');
    setMore(''); setMoreOpen(false); setMoreError(null);
  }

  // More time typed in minutes, from the reminder.
  const [moreOpen, setMoreOpen] = useState(false);
  const [more, setMore] = useState('');
  const [moreError, setMoreError] = useState(null);
  const moreId = useId();
  function submitMore(e) {
    e.preventDefault();
    const n = Number(more);
    if (!more.trim() || !Number.isInteger(n) || n < 1) return setMoreError(t('timer.errNumber'));
    if (n > headroom) return setMoreError(t('timer.errMax', { max: headroom }));
    extend(n);
  }

  if (off) {
    const stillOn = off.state === 'on';
    const wing = view.control === 'wing';
    return (
      <div className="center" role="status" aria-live="polite">
        <span className={`center-badge ${stillOn ? 'tone-on' : 'tone-off'}`}><Icon name={stillOn ? 'snow' : 'power'} size={32} /></span>
        <h1 className="center-title">{t(stillOn ? 'timer.staysTitle' : wing ? 'timer.offTitleWing' : 'timer.offTitle')}</h1>
        <p className="muted">{t('loc.room', { code: view.room.code })}</p>
        <p className="muted">{t(off.reason === 'timer' ? 'timer.offByTimer' : 'timer.offByLeave')}</p>
        {stillOn && <p className="muted small">{t(off.stays === 'schedule' ? 'timer.staysSchedule' : wing ? 'timer.staysOthersWing' : 'timer.staysOthers')}</p>}
        {!stillOn && off.reason === 'timer' && <p className="muted small">{t('timer.offAgain')}</p>}
        {!stillOn && off.reason === 'timer' && <Button variant="secondary" icon="power" onClick={onTurnOnAgain}>{t('timer.turnOnAgain')}</Button>}
      </div>
    );
  }

  async function apply(minutes) {
    setBusy(true);
    setFailed(false);
    try {
      let res;
      try {
        res = minutes === null
          ? (timer ? await api.cancelTimer(roomId, timer.id) : { timer: null })
          : await api.setTimer(roomId, minutes, timer?.id);
      } catch (e) {
        if (e.status !== 404 || minutes === null) throw e;
        res = await api.setTimer(roomId, minutes); // the server no longer had it (it ended, or the demo restarted)
      }
      setTimer(res.timer);
    } catch (e) {
      setFailed(e.status === 409 && e.code === 'room_full' ? 'full' : true);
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
      <h1 className="center-title">{t(joined ? 'started.joinedTitle' : view.control === 'wing' ? 'started.titleWing' : 'started.title')}</h1>
      <p className="muted">{t('loc.room', { code: view.room.code })}</p>
      {joined
        ? <p className="pill-note">{t('started.joinedNote')}</p>
        : <p className="pill-note">{t(view.control === 'wing' ? 'started.autoOffWing' : 'started.autoOff', { mins: t('minutes', { n: view.rules.emptyOffMinutes }) })}</p>}
      {view.control === 'wing' && !joined && <p className="muted small">{t('wing.startedRooms', { codes: view.unit.codes.join('، ') })}</p>}

      {(
        <section className="timer" aria-labelledby={`${inputId}-t`}>
          <h2 id={`${inputId}-t`} className="section-title">{t(joined ? 'timer.titleJoined' : 'timer.title')}</h2>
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

          {timer && !warning && (
            <div className="timer-card">
              <p className="timer-set">
                <Icon name="timer" size={18} /> {t(joined ? 'timer.setJoined' : 'timer.set', { time: fmt.time(timer.endsAt) })}
              </p>
              <p className="muted small">{t('timer.remindNote', { mins: t('minutes', { n: warn }) })}</p>
              <p className="muted small">{t(timer.network === 'campus' ? 'timer.countedCampus' : 'timer.countedMobile')}</p>
            </div>
          )}

          {warning && (
            <div className="timer-warn" role="alert" ref={warnRef}>
              <p className="timer-warn-title"><Icon name="timer" size={20} /> {t(joined ? 'timer.warnTitleJoined' : 'timer.warnTitle', { mins: t('minutes', { n: Math.max(1, Math.ceil(left)) }), time: fmt.time(timer.endsAt) })}</p>
              <p className="small">{t('timer.warnAsk')}</p>
              <div className="chips">
                {[30, 60].filter((m) => m <= headroom).map((m) => (
                  <button key={m} type="button" className="chip" disabled={busy} onClick={() => extend(m)}>
                    {t(m === 30 ? 'timer.add30' : 'timer.add60')}
                  </button>
                ))}
                <button type="button" className={`chip${moreOpen ? ' is-on' : ''}`} aria-pressed={moreOpen} disabled={busy} onClick={() => setMoreOpen((o) => !o)}>
                  {t('timer.addOther')}
                </button>
              </div>
              {moreOpen && (
                <form className="custom-timer" onSubmit={submitMore} noValidate>
                  <label htmlFor={moreId} className="field-label">{t('timer.addLabel')}</label>
                  <div className="custom-row">
                    <input
                      id={moreId}
                      className={`input${moreError ? ' has-error' : ''}`}
                      inputMode="numeric"
                      autoComplete="off"
                      value={more}
                      onChange={(e) => setMore(e.target.value.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)))}
                      aria-invalid={Boolean(moreError)}
                      aria-describedby={`${moreId}-h`}
                    />
                    <Button type="submit" block={false} busy={busy}>{t('timer.addConfirm')}</Button>
                  </div>
                  <p id={`${moreId}-h`} className={moreError ? 'field-error' : 'field-help'}>{moreError || t('timer.addHelp', { max: headroom })}</p>
                </form>
              )}
              <Button variant="secondary" icon="power" busy={busy} onClick={() => turnOff('left')}>{t(joined ? 'timer.offNowJoined' : 'timer.offNow')}</Button>
            </div>
          )}

          {failed && <p className="field-error">{t(failed === 'full' ? 'timer.errFull' : 'errors.generic')}</p>}
          <p className="muted small">{t(view.control === 'wing' ? 'timer.everyoneNoteWing' : 'timer.everyoneNote')}</p>

          {(timer || !joined) && !warning && (
            <Button variant="secondary" icon="logout" busy={busy} onClick={() => turnOff('left')}>{t(joined ? 'timer.leavingJoined' : 'timer.leaving')}</Button>
          )}

          {DEMO && timer && (
            <button type="button" className="link demo-skip" onClick={() => clock.jump(warning ? left : left - warn)}>
              {t(warning ? 'timer.demoSkipOff' : 'timer.demoSkipWarn', { mins: warn })}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
