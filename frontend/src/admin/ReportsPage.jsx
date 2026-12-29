import { useSearchParams } from 'react-router-dom';
import { guardedAdminApi as adminApi } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import AdminShell from './AdminShell.jsx';
import BarChart from './BarChart.jsx';
import PageState from './PageState.jsx';
import { useLoad } from './useAdmin.js';

function Kpi({ value, label, hint }) {
  return (
    <div className="kpi">
      <p className="kpi-value">{value}</p>
      <p className="kpi-label">{label}</p>
      {hint && <p className="kpi-hint">{hint}</p>}
    </div>
  );
}

// What students chose when they scanned the code of an empty room, and what declining cost.
function Choices({ c }) {
  const { t, fmt } = useLang();
  const wing = c.control === 'wing';
  const offered = c.accepted + c.declined;
  const hours = Math.round(c.extraRoomMinutes / 6) / 10;
  if (offered + c.noOption === 0) {
    return (
      <section className="panel-box choices" aria-labelledby="choices-h">
        <h2 id="choices-h" className="panel-title"><Icon name="users" size={18} />{t('admin.reports.choicesTitle')}</h2>
        <p className="muted">{t('admin.reports.choicesNone')}</p>
      </section>
    );
  }
  return (
    <section className="panel-box choices" aria-labelledby="choices-h">
      <h2 id="choices-h" className="panel-title"><Icon name="users" size={18} />{t('admin.reports.choicesTitle')}</h2>
      <p className="muted small">{t(wing ? 'admin.reports.choicesIntroWing' : 'admin.reports.choicesIntro')}</p>
      <div className="choice-stats">
        <p className="choice-stat ok"><b>{c.accepted}</b>{t('admin.reports.accepted')}</p>
        <p className="choice-stat no"><b>{c.declined}</b>{t(wing ? 'admin.reports.declinedWing' : 'admin.reports.declined')}</p>
        <p className="choice-stat"><b>{c.noOption}</b>{t('admin.reports.noOption')}</p>
      </div>
      {offered > 0 && (
        <>
          <div className="choice-bar" aria-hidden="true">
            <span className="ok" style={{ width: `${(c.accepted / offered) * 100}%` }} />
            <span className="no" style={{ width: `${(c.declined / offered) * 100}%` }} />
          </div>
          <p className="small">{t('admin.reports.rate', { p: Math.round((c.accepted / offered) * 100) })}</p>
        </>
      )}
      {c.declined > 0 && (
        <>
          <p className="small extra-line">
            {wing
              ? t('admin.reports.extraWing', { n: c.declined, wings: c.declined, rooms: c.roomsCooledByDeclines, h: hours, kwh: c.extraKwh })
              : t('admin.reports.extra', { h: hours, kwh: c.extraKwh })}
          </p>
          <h3 className="field-label">{t('admin.reports.declinedTitle')}</h3>
          <ul className="declined-list">
            {c.declinedList.map((d) => (
              <li key={`${d.at}-${d.code}`}>
                <span>{t('admin.reports.declinedRow', { time: fmt.time(d.at), code: d.code, wing: `${d.floor}${d.wing}`, rooms: d.roomsCooled })}</span>
                <span className="muted nowrap">{d.stillOn ? t('admin.reports.stillOn') : ''}{d.stillOn && d.minutes ? ' · ' : ''}{d.minutes ? t(d.minutes < 60 ? 'admin.reports.m' : 'admin.reports.hm', { h: Math.floor(d.minutes / 60), m: d.minutes < 60 ? d.minutes : d.minutes % 60 }) : ''}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">{t('admin.reports.choicesHint')}</p>
    </section>
  );
}

function downloadCsv(rows, building) {
  const head = ['room', 'capacity', 'ac_minutes', 'lecture_minutes', 'qr_minutes', 'manual_minutes', 'peak_people', 'lectures_held'];
  const lines = rows.map((r) => [r.code, r.capacity, r.acMinutes, r.lectureMinutes, r.studentMinutes, r.manualMinutes, r.peak ?? '', r.lectures].join(','));
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hawak-building-${building}-today.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function ReportsPage() {
  const { t, fmt } = useLang();
  const [params] = useSearchParams();
  const building = params.get('b') || '6';
  const state = useLoad(() => adminApi.getReport(building), [building]);
  const { data } = state;

  const dur = (m) => (m === 0 ? '—' : m < 60 ? t('admin.reports.m', { m }) : t('admin.reports.hm', { h: Math.floor(m / 60), m: m % 60 }));
  const hour = (hh) => fmt.time(hh).replace(/:00/, '');

  return (
    <PageState {...state}>
      {data && (
        <AdminShell>
          <div className="monitor-head">
            <h1 className="admin-h1">{t('admin.reports.title')} · {t('loc.building', { n: building })}</h1>
            <p className="muted small">
              {t('admin.reports.period', { from: fmt.time(data.period.from), to: fmt.time(data.period.to) })} · {t('admin.reports.simulated')}
              {' · '}{t(data.estimateSource === 'model' ? 'admin.sourceModel' : 'admin.sourceFallback')}
            </p>
          </div>

          <section className="kpis" aria-label={t('admin.reports.title')}>
            <Kpi value={Math.round(data.totals.acMinutes / 6) / 10} label={t('admin.reports.acHours')} hint={t('admin.reports.acHoursHint', { n: Math.round(data.totals.baselineMinutes / 60) })} />
            <Kpi value={data.totals.saved.kwh} label={t('admin.reports.saved')} hint={t('admin.reports.savedHint', { n: data.totals.saved.sar })} />
            <Kpi value={`${data.totals.qrRooms} / ${data.totals.rooms}`} label={t('admin.reports.qrRooms')} />
            <Kpi value={data.busiestHour ? fmt.time(data.busiestHour) : t('admin.reports.busiestNone')} label={t('admin.reports.busiest')} />
          </section>

          <div className="report-charts">
            <BarChart data={data.hourly} valueKey="cooled" max={data.totals.rooms} label={`${t('admin.reports.cooledChart')} (${t('admin.reports.ofRooms', { n: data.totals.rooms })})`} formatHour={hour} />
            <BarChart data={data.hourly} valueKey="people" label={t('admin.reports.peopleChart')} formatHour={hour} tone="lecture" />
          </div>

          <Choices c={data.choices} />

          <section className="panel-box unused" aria-labelledby="unused-h">
            <h2 id="unused-h" className="panel-title"><Icon name="moon" size={18} />{t('admin.reports.unusedTitle')}</h2>
            {data.unused.length ? (
              <>
                <p className="chips">{data.unused.map((c) => <span key={c} className="chip">{c}</span>)}</p>
                <p className="muted small">{t('admin.reports.unusedHint')}</p>
              </>
            ) : <p className="muted">{t('admin.reports.unusedNone')}</p>}
          </section>

          <section className="report-table-wrap" aria-labelledby="rooms-h">
            <div className="table-head">
              <h2 id="rooms-h" className="panel-title">{t('admin.reports.roomsTitle')}</h2>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadCsv(data.rooms, building)}>{t('admin.reports.download')}</button>
            </div>
            <div className="table-scroll">
              <table className="report-table">
                <thead>
                  <tr>{['room', 'ac', 'lecture', 'qr', 'manual', 'peak', 'lectures'].map((c) => <th key={c} scope="col">{t(`admin.reports.col.${c}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {data.rooms.map((r) => (
                    <tr key={r.id}>
                      <th scope="row">{r.code}</th>
                      <td><b>{dur(r.acMinutes)}</b></td>
                      <td>{dur(r.lectureMinutes)}</td>
                      <td>{dur(r.studentMinutes)}</td>
                      <td>{dur(r.manualMinutes)}</td>
                      <td>{r.noData && r.peak === null ? t('admin.reports.noData') : t('admin.tile.count', { n: r.peak ?? 0, cap: r.capacity })}</td>
                      <td>{r.lectures}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">{t('admin.reports.assumptions', { kw: data.totals.saved.assumptions.kwPerCooledRoom, sar: data.totals.saved.assumptions.sarPerKwh, from: fmt.time(data.totals.saved.assumptions.baselineFrom) })}</p>
          </section>
        </AdminShell>
      )}
    </PageState>
  );
}
