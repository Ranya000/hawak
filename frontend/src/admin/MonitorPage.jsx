import { Link, useSearchParams } from 'react-router-dom';
import { guardedAdminApi as adminApi } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import AdminShell from './AdminShell.jsx';
import RoomTile from './RoomTile.jsx';
import RoomDrawer from './RoomDrawer.jsx';
import { useLoad } from './useAdmin.js';

const REFRESH_MS = 30000;

function Kpi({ value, label, hint, highlight }) {
  return (
    <div className={`kpi${highlight ? ' kpi-hl' : ''}`}>
      <p className="kpi-value">{value}</p>
      <p className="kpi-label">{label}</p>
      {hint && <p className="kpi-hint">{hint}</p>}
    </div>
  );
}

export default function MonitorPage() {
  const { t, fmt } = useLang();
  const [params, setParams] = useSearchParams();
  const building = params.get('b') || '6';
  const roomId = params.get('room');
  const { status, data, error, reload } = useLoad(() => adminApi.getBuilding(building), [building], REFRESH_MS);

  const openRoom = (id) => { params.set('room', id); setParams(params); };
  const closeRoom = () => { params.delete('room'); setParams(params); };

  if (status === 'loading' && !data) {
    return <AdminShell><div className="admin-skeleton" aria-busy="true" /></AdminShell>;
  }
  if (!data) {
    return (
      <AdminShell>
        <div className="soon">
          <h1>{t(error?.code === 'network' ? 'errors.network' : 'errors.generic')}</h1>
          <button type="button" className="btn btn-secondary" onClick={() => reload()}>{t('actions.retry')}</button>
        </div>
      </AdminShell>
    );
  }

  const k = data.kpis;
  return (
    <AdminShell alertCount={k.alerts}>
      <div className="monitor-head">
        <h1 className="admin-h1">{t('admin.nav.monitor')} · {t('loc.building', { n: data.building.id })}</h1>
        <p className="muted small">
          {t('admin.updated', { time: fmt.time(data.now) })}
          {' · '}
          {t(data.estimateSource === 'model' ? 'admin.sourceModel' : 'admin.sourceFallback')}
        </p>
      </div>

      <section className="kpis" aria-label={t('admin.nav.monitor')}>
        {data.control === 'wing' ? (
          <>
            <Kpi value={`${k.on} / ${k.total}`} label={t('admin.kpi.onWing')} hint={t('admin.kpi.onWingHint', { n: k.roomsCooled, m: k.rooms })} />
            <Kpi value={k.onEmpty} label={t('admin.kpi.onEmptyWing')} hint={k.onEmpty ? t('admin.kpi.onEmptyHint') : null} highlight={k.onEmpty > 0} />
          </>
        ) : (
          <>
            <Kpi value={`${k.on} / ${k.total}`} label={t('admin.kpi.on')} />
            <Kpi value={k.onEmpty} label={t('admin.kpi.onEmpty')} hint={k.onEmpty ? t('admin.kpi.onEmptyHint') : null} highlight={k.onEmpty > 0} />
          </>
        )}
        <Kpi value={k.alerts} label={t('admin.kpi.alerts')} />
        <Kpi value={k.savedToday.kwh} label={t('admin.kpi.saved')} hint={t('admin.kpi.savedSar', { n: k.savedToday.sar })} />
      </section>

      <div className="monitor-body">
        <div className="floors">
          {data.floors.map((f) => (
            <section key={f.floor} className="floor" aria-labelledby={`floor-${f.floor}`}>
              <header className="floor-head">
                <h2 id={`floor-${f.floor}`}>{t('loc.floor', { n: f.floor })}</h2>
                <span className="muted small">{t(f.control === 'wing' ? 'admin.floorControlWing' : 'admin.floorControl')}</span>
              </header>
              {f.wings.map((w) => (
                <div key={w.wing} className={`wing${w.unit ? ` wing-unit unit-${w.unit.offIn !== null ? 'warn' : w.unit.ac}` : ''}`}>
                  <h3 className="wing-label">{t('loc.wing', { w: w.wing })}</h3>
                  {w.unit && (
                    <p className="unit-line">
                      <Icon name={w.unit.ac === 'on' ? 'snow' : 'power'} size={15} />
                      <b>{w.unit.offIn !== null ? t('admin.unit.empty', { n: w.unit.offIn }) : w.unit.reason ? t(`admin.unit.${w.unit.reason.kind}`, { code: w.unit.reason.code }) : t('admin.unit.off')}</b>
                      <span className="muted">{t('admin.unit.people', { occ: w.unit.occupied, rooms: w.unit.rooms })}</span>
                    </p>
                  )}
                  <div className="tiles">
                    {w.rooms.map((r) => <RoomTile key={r.id} room={r} selected={r.id === roomId} onOpen={openRoom} />)}
                  </div>
                </div>
              ))}
            </section>
          ))}
          <ul className="legend" aria-label={t('admin.legend.title')}>
            {['lecture', 'on', 'off', 'warn', 'error'].map((tone) => (
              <li key={tone}><i className={`legend-swatch tile-${tone}`} />{t(`admin.legend.${tone}`)}</li>
            ))}
            <li className="muted">{t('admin.legend.count')}</li>
          </ul>
        </div>

        <aside className="alerts-panel" aria-labelledby="alerts-title">
          <h2 id="alerts-title" className="panel-title"><Icon name="bell" size={18} />{t('admin.alertsTitle')}</h2>
          {data.alerts.length === 0 && <p className="muted small">{t('admin.alertsEmpty')}</p>}
          <ul className="alert-list">
            {data.alerts.map((a) => (
              <li key={a.id}>
                <button type="button" className={`alert-item alert-${a.type}`} onClick={() => openRoom(a.roomId)}>
                  <b>{a.roomCode} · {t(`admin.alert.${a.type}`)}</b>
                  <span className="small">
                    {a.report ? `${t(`report.${a.report}`)} · ` : ''}{t('admin.alert.at', { time: fmt.time(a.at) })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Link className="panel-link" to={`/admin/alerts?b=${building}`}>{t('admin.alertsAll')}</Link>
        </aside>
      </div>

      {roomId && <RoomDrawer roomId={roomId} onClose={closeRoom} onChanged={() => reload(true)} />}
    </AdminShell>
  );
}
