import { useEffect, useRef } from 'react';
import { guardedAdminApi as adminApi } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import DayChart from './DayChart.jsx';
import AcTimeline from './AcTimeline.jsx';
import ManualControl from './ManualControl.jsx';
import { tileLine } from './RoomTile.jsx';
import { useLoad } from './useAdmin.js';

export default function RoomDrawer({ roomId, onClose, onChanged }) {
  const { t, fmt } = useLang();
  const { data, status, reload } = useLoad(() => adminApi.getRoomDetail(roomId), [roomId], 30000);
  const ref = useRef(null);
  const returnFocus = useRef(document.activeElement);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Focus the dialog when it opens, close on Escape, and return focus to the tile afterwards.
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKey);
    const back = returnFocus.current;
    return () => { document.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, []);

  const changed = () => { reload(true); onChanged(); };

  return (
    <>
      <div className="overlay" onClick={onClose} aria-hidden="true" />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" ref={ref} tabIndex={-1}>
        {!data ? (
          <div className="admin-skeleton" aria-busy={status === 'loading'} />
        ) : (
          <>
            <header className="drawer-head">
              <div>
                <p className="muted small">{[t('loc.floor', { n: data.room.floor }), t('loc.wing', { w: data.room.wing }), t('admin.room.capacity', { n: data.room.capacity })].join(' · ')}</p>
                <h2 id="drawer-title" className="drawer-title">{t('loc.room', { code: data.room.code })}</h2>
              </div>
              <button type="button" className="icon-btn" onClick={onClose} aria-label={t('admin.room.close')}><Icon name="close" /></button>
            </header>

            <div className={`panel-box status-box tone-${data.room.status.tone}`}>
              <p><b>{data.room.ac === 'on' ? t('admin.room.acOn') : t('admin.room.acOff')}</b>
                {data.source && <> · {t(`admin.room.by.${data.source}`)}</>}
                {data.onSince && <> · {t('admin.room.since', { time: fmt.time(data.onSince) })}</>}
              </p>
              {['emptyOn', 'noData', 'failed', 'manualOff'].includes(data.room.status.kind) && (
                <p className="small"><b>{tileLine(t, fmt, data.room.status)}</b></p>
              )}
              <p className="small">
                {data.room.estimated === null ? t('admin.room.unknown') : t('admin.room.estimated', { n: data.room.estimated })}
                {' · '}
                {data.nextLecture ? t('admin.room.next', { time: fmt.time(data.nextLecture.start) }) : t('admin.room.noNext')}
              </p>
            </div>

            <section>
              <h3 className="panel-title">{t('admin.room.chartTitle')}</h3>
              <DayChart series={data.series} hours={data.hours} capacity={data.room.capacity} />
            </section>

            <section>
              <h3 className="panel-title">{t('admin.room.timelineTitle')}</h3>
              <AcTimeline intervals={data.intervals} hours={data.hours} now={data.now} />
            </section>

            <section>
              <h3 className="panel-title">{t('admin.room.manualTitle')}</h3>
              {data.unit && <p className="readonly-note wing-manual"><Icon name="info" size={18} />{t('admin.room.wingNote', { codes: data.unit.codes.join('، ') })}</p>}
              <ManualControl roomId={roomId} acState={data.room.ac} override={data.override} onDone={changed} />
            </section>

            <section>
              <h3 className="panel-title">{t('admin.room.logTitle')}</h3>
              {data.log.length === 0 ? <p className="muted small">{t('admin.room.logEmpty')}</p> : (
                <table className="log">
                  <tbody>
                    {data.log.map((l, i) => (
                      <tr key={i}>
                        <td className="nowrap">{fmt.time(l.at)}</td>
                        <td>{t(l.action === 'on' ? 'admin.room.logOn' : 'admin.room.logOff')}</td>
                        <td>{t(`admin.room.reasonKey.${l.reason}`)}{l.note ? ` · ${l.note}` : ''}{l.by ? ` · ${l.by}` : ''}</td>
                        <td className={`nowrap log-${l.status}`}>
                          <Icon name={l.status === 'confirmed' ? 'check' : l.status === 'failed' ? 'error' : 'clock'} size={15} />
                          {t(l.status === 'confirmed' ? 'admin.room.ok' : l.status === 'failed' ? 'admin.room.fail' : 'admin.room.wait')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
      </aside>
    </>
  );
}
