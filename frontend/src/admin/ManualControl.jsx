import { useId, useRef, useState, useEffect } from 'react';
import { guardedAdminApi as adminApi } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import { useSession } from './auth.jsx';

const DURATIONS = [
  { v: '30', label: 'admin.room.d30' },
  { v: '60', label: 'admin.room.d60' },
  { v: '120', label: 'admin.room.d120' },
  { v: 'close', label: 'admin.room.dClose' },
];

export default function ManualControl({ roomId, acState, override, onDone }) {
  const { t, fmt } = useLang();
  const id = useId();
  // Suggest the opposite of the current state.
  const [action, setAction] = useState(acState === 'on' ? 'off' : 'on');
  const [duration, setDuration] = useState('60');
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | pending | failed
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const session = useSession();
  const by = session ? `${t(`login.role.${session.user.role}`)} (${session.user.username})` : '';

  async function apply(e) {
    e.preventDefault();
    if (!reason.trim()) return setReasonErr(true);
    setPhase('pending');
    try {
      const { command } = await adminApi.setOverride(roomId, { action, minutes: duration === 'close' ? null : Number(duration), reason, by });
      const poll = async () => {
        const { command: c } = await adminApi.getCommand(command.id);
        if (c.status === 'pending') timer.current = setTimeout(poll, 700);
        else if (c.status === 'confirmed') { setPhase('idle'); setReason(''); onDone(); }
        else { setPhase('failed'); onDone(); }
      };
      timer.current = setTimeout(poll, 700);
    } catch {
      setPhase('failed');
    }
  }

  async function end() {
    setPhase('pending');
    try { await adminApi.clearOverride(roomId, { by }); } finally { setPhase('idle'); onDone(); }
  }

  if (override) {
    return (
      <div className="panel-box manual-active">
        <p><b>{t('admin.room.manualActive', { action: t(override.action === 'on' ? 'admin.room.turnOn' : 'admin.room.turnOff'), time: fmt.time(override.until) })}</b></p>
        <p className="small">{t('admin.room.manualReason', { reason: override.reason, by: override.by })}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={end} disabled={phase === 'pending'}>{t('admin.room.manualEnd')}</button>
      </div>
    );
  }

  return (
    <form className="panel-box manual" onSubmit={apply} noValidate>
      <fieldset className="seg-control">
        <legend className="field-label">{t('admin.room.action')}</legend>
        {['off', 'on'].map((a) => (
          <label key={a} className={`seg-option${action === a ? ' is-on' : ''}${a === 'off' ? ' danger' : ''}`}>
            <input type="radio" name={`${id}-a`} value={a} checked={action === a} onChange={() => setAction(a)} />
            {t(a === 'on' ? 'admin.room.turnOn' : 'admin.room.turnOff')}
          </label>
        ))}
      </fieldset>
      <div className="manual-row">
        <div className="field">
          <label className="field-label" htmlFor={`${id}-d`}>{t('admin.room.duration')}</label>
          <select id={`${id}-d`} className="input input-sm" value={duration} onChange={(e) => setDuration(e.target.value)}>
            {DURATIONS.map((d) => <option key={d.v} value={d.v}>{t(d.label)}</option>)}
          </select>
        </div>
        <div className="field grow">
          <label className="field-label" htmlFor={`${id}-r`}>{t('admin.room.reason')}</label>
          <input id={`${id}-r`} className={`input input-sm${reasonErr ? ' has-error' : ''}`} placeholder={t('admin.room.reasonPh')} value={reason}
            onChange={(e) => { setReason(e.target.value); setReasonErr(false); }} aria-invalid={reasonErr} aria-describedby={`${id}-re`} maxLength={80} />
          <p id={`${id}-re`} className={reasonErr ? 'field-error' : 'field-help'}>{reasonErr ? t('admin.room.reasonErr') : t('admin.room.backToAuto')}</p>
        </div>
      </div>
      <div className="manual-foot" aria-live="polite">
        <button type="submit" className={`btn btn-sm ${action === 'off' ? 'btn-danger' : 'btn-primary'}`} disabled={phase === 'pending'}>
          {phase === 'pending' ? t('admin.room.pending') : t('admin.room.apply')}
        </button>
        {phase === 'failed' && <span className="field-error">{t('admin.room.failed')}</span>}
      </div>
    </form>
  );
}
