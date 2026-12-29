import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { guardedAdminApi as adminApi } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import { useSession } from './auth.jsx';
import Icon from '../components/Icon.jsx';
import AdminShell from './AdminShell.jsx';
import PageState from './PageState.jsx';
import { useLoad } from './useAdmin.js';

const ICON = { no_data: 'wifiOff', student_report: 'bell', manual_active: 'hand', command_failed: 'error' };
const FILTERS = ['open', 'resolved', 'all'];

function What({ a }) {
  const { t, fmt } = useLang();
  const d = a.detail;
  if (a.type === 'no_data') return d.fallbackUntil ? t('admin.alertsPage.what.no_dataUntil', { time: fmt.time(d.fallbackUntil) }) : t('admin.alertsPage.what.no_data');
  if (a.type === 'student_report') return <>{t('admin.alertsPage.what.student_report', { report: t(`report.${d.report}`) })}{d.note && <><br />«{d.note}»</>}</>;
  if (a.type === 'manual_active') {
    if (!d.action) return t('admin.alertsPage.what.manual_activeEnded');
    return t('admin.alertsPage.what.manual_active', { action: t(d.action === 'on' ? 'admin.room.turnOn' : 'admin.room.turnOff'), time: fmt.time(d.until), reason: d.reason });
  }
  return t(`admin.alertsPage.what.${a.type}`);
}

function AlertCard({ a, building, onResolved }) {
  const { t, fmt } = useLang();
  const [mode, setMode] = useState('view'); // view | note | sending | error
  const [note, setNote] = useState('');
  const session = useSession();
  const send = async () => {
    setMode('sending');
    try {
      await adminApi.resolveAlert(a.id, { by: `${t(`login.role.${session.user.role}`)} (${session.user.username})`, note });
      onResolved();
    } catch {
      setMode('error');
    }
  };
  return (
    <li className={`alert-card alert-${a.type}${a.resolved ? ' is-resolved' : ''}`}>
      <span className="alert-icon" aria-hidden="true"><Icon name={ICON[a.type] || 'alert'} size={20} /></span>
      <div className="alert-main">
        <p className="alert-title"><b>{a.roomCode}</b> · {t(`admin.alert.${a.type}`)}</p>
        <p className="alert-what"><What a={a} /></p>
        <p className="muted small">
          {t('admin.alert.at', { time: fmt.time(a.at) })}
          {a.resolved && <> · {t('admin.alertsPage.resolvedLine', { time: fmt.time(a.resolvedAt), by: a.resolvedBy || '' })}{a.resolvedNote && <> · «{a.resolvedNote}»</>}</>}
        </p>
        {(mode === 'note' || mode === 'sending' || mode === 'error') && (
          <div className="resolve-form">
            <label className="visually-hidden" htmlFor={`note-${a.id}`}>{t('admin.alertsPage.notePh')}</label>
            <input id={`note-${a.id}`} className="input-sm grow" value={note} maxLength={200} placeholder={t('admin.alertsPage.notePh')} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="btn btn-primary btn-sm" disabled={mode === 'sending'} onClick={send}>{t('admin.alertsPage.confirm')}</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={mode === 'sending'} onClick={() => setMode('view')}>{t('admin.alertsPage.cancel')}</button>
            {mode === 'error' && <p className="field-error" role="alert">{t('admin.alertsPage.error')}</p>}
          </div>
        )}
      </div>
      <div className="alert-actions">
        <Link className="btn btn-secondary btn-sm" to={`/admin?b=${building}&room=${a.roomId}`}>{t('admin.alertsPage.viewRoom')}</Link>
        {!a.resolved && mode === 'view' && <button type="button" className="btn btn-primary btn-sm" onClick={() => setMode('note')}>{t('admin.alertsPage.resolve')}</button>}
      </div>
    </li>
  );
}

export default function AlertsPage() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const building = params.get('b') || '6';
  const filter = FILTERS.includes(params.get('show')) ? params.get('show') : 'open';
  const state = useLoad(() => adminApi.getAlerts(building), [building], 30000);
  const { data } = state;

  const shown = data ? data.alerts.filter((a) => filter === 'all' || (filter === 'open' ? !a.resolved : a.resolved)) : [];
  const setFilter = (f) => { params.set('show', f); setParams(params); };

  return (
    <PageState {...state}>
      {data && (
        <AdminShell alertCount={data.counts.open}>
          <div className="monitor-head">
            <h1 className="admin-h1">{t('admin.alertsPage.title')} · {t('loc.building', { n: building })}</h1>
          </div>
          <div className="segmented" role="group" aria-label={t('admin.alertsPage.title')}>
            {FILTERS.map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>
                {t(`admin.alertsPage.${f}`)}
                <span className="seg-count">{f === 'all' ? data.counts.open + data.counts.resolved : data.counts[f]}</span>
              </button>
            ))}
          </div>
          {shown.length ? (
            <ul className="alert-cards">
              {shown.map((a) => <AlertCard key={a.id} a={a} building={building} onResolved={() => state.reload(true)} />)}
            </ul>
          ) : (
            <div className="empty-box">
              <Icon name="check" size={28} />
              <p>{t(filter === 'resolved' ? 'admin.alertsPage.emptyResolved' : 'admin.alertsPage.emptyOpen')}</p>
            </div>
          )}
        </AdminShell>
      )}
    </PageState>
  );
}
