import { useLang } from '../i18n/index.jsx';

const toMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

export default function AcTimeline({ intervals, hours, now }) {
  const { t, fmt } = useLang();
  const x0 = toMin(hours.open), x1 = toMin(hours.close);
  const pct = (m) => `${((m - x0) / (x1 - x0)) * 100}%`;
  const labels = [];
  for (let m = Math.ceil(x0 / 180) * 180; m <= x1; m += 180) labels.push(m);
  return (
    <div className="timeline">
      <div className="timeline-bar" role="list" aria-label={t('admin.room.timelineTitle')}>
        {intervals.map((i) => (
          <span
            key={i.from}
            role="listitem"
            className={`seg seg-${i.source}`}
            style={{ insetInlineStart: pct(toMin(i.from)), width: `calc(${pct(toMin(i.to))} - ${pct(toMin(i.from))})` }}
            aria-label={`${fmt.time(i.from)} – ${i.open ? t('admin.room.timelineNow') : fmt.time(i.to)} · ${t(`admin.room.by.${i.source}`)}`}
            title={`${fmt.time(i.from)} – ${i.open ? t('admin.room.timelineNow') : fmt.time(i.to)}`}
          />
        ))}
        <span className="now-mark" style={{ insetInlineStart: pct(toMin(now)) }} aria-hidden="true" />
      </div>
      <div className="timeline-labels" aria-hidden="true">
        {labels.map((m) => (
          <span key={m} style={{ insetInlineStart: pct(m) }}>{fmt.time(`${String(Math.floor(m / 60)).padStart(2, '0')}:00`).replace(/:00/, '')}</span>
        ))}
      </div>
    </div>
  );
}
