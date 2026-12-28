import { useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Shell from '../components/Shell.jsx';
import Status from '../components/Status.jsx';
import Button from '../components/Button.jsx';
import RoomHeading from '../components/RoomHeading.jsx';
import ErrorView from './ErrorView.jsx';
import { useRoom } from './useRoom.js';

const TYPES = ['notCooling', 'tooCold', 'onEmpty', 'noise', 'other'];

export default function ReportPage() {
  const { roomId } = useParams();
  const { t } = useLang();
  const id = useId();
  const { status, data, error, reload } = useRoom(roomId);
  const [type, setType] = useState(null);
  const [note, setNote] = useState('');
  const [typeError, setTypeError] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [sendError, setSendError] = useState(false);

  if (status === 'loading' && !data) return <Shell><div className="skeleton" aria-busy="true" /></Shell>;
  if (status === 'error') return <Shell><ErrorView error={error} onRetry={reload} /></Shell>;

  async function submit(e) {
    e.preventDefault();
    if (!type) return setTypeError(true);
    setSending(true);
    setSendError(false);
    try {
      await api.report(roomId, { type, note: note.trim() });
      setSent(true);
    } catch {
      setSendError(true);
    } finally {
      setSending(false);
    }
  }

  const back = <Link to={`/r/${roomId}`} className="btn btn-secondary btn-block"><span>{t('actions.back')}</span></Link>;

  if (sent) {
    return (
      <Shell>
        <RoomHeading room={data.room} />
        <Status tone="on" title={t('report.done')} detail={t('report.doneHint')} live />
        {back}
      </Shell>
    );
  }

  return (
    <Shell>
      <RoomHeading room={data.room} />
      <h2 className="section-title">{t('report.title')}</h2>
      <form className="form" onSubmit={submit} noValidate>
        <fieldset className="suggest" aria-describedby={typeError ? `${id}-te` : undefined}>
          <legend className="field-label">{t('report.question')}</legend>
          <div className="suggest-list">
            {TYPES.map((k) => (
              <label key={k} className={`option compact${type === k ? ' is-selected' : ''}`}>
                <input type="radio" name="type" value={k} checked={type === k} onChange={() => { setType(k); setTypeError(false); }} />
                <span className="option-name">{t(`report.${k}`)}</span>
              </label>
            ))}
          </div>
          {typeError && <p id={`${id}-te`} className="field-error">{t('report.errType')}</p>}
        </fieldset>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-n`}>{t('report.note')}</label>
          <textarea id={`${id}-n`} className="input textarea" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {sendError && <Status tone="error" title={t('errors.generic')} live />}
        <Button type="submit" busy={sending}>{t('report.submit')}</Button>
        {back}
      </form>
    </Shell>
  );
}
