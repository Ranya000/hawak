import { useLang } from '../i18n/index.jsx';

const toMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const W = 460, H = 160, PAD = { top: 10, bottom: 22, side: 30 };

// Estimated people (model) against connected devices, from opening time to closing time.
export default function DayChart({ series, hours, capacity }) {
  const { t, fmt, dir } = useLang();
  // From opening time to an hour after now, so the day so far is readable.
  const x0 = toMin(hours.open);
  const x1 = Math.min(toMin(hours.close), Math.max(x0 + 180, Math.ceil(toMin(series[series.length - 1]?.t || hours.open) / 60) * 60 + 60));
  const maxV = Math.max(capacity, ...series.map((p) => p.devices || 0));
  const top = Math.ceil(maxV / 10) * 10 || 10;
  const plotW = W - PAD.side * 2, plotH = H - PAD.top - PAD.bottom;
  // In RTL time runs right to left, like the rest of the page.
  const sx = (m) => { const f = (m - x0) / (x1 - x0); return PAD.side + (dir === 'rtl' ? 1 - f : f) * plotW; };
  const sy = (v) => PAD.top + plotH - (v / top) * plotH;

  const path = (key) => {
    let d = '', pen = false;
    for (const p of series) {
      if (p[key] === null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${sx(toMin(p.t)).toFixed(1)},${sy(p[key]).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const ticks = [];
  const step = x1 - x0 > 360 ? 120 : 60;
  for (let m = Math.ceil(x0 / step) * step; m <= x1; m += step) ticks.push(m);
  const last = [...series].reverse().find((p) => p.estimated !== null);

  return (
    <figure className="chart">
      <figcaption className="chart-legend">
        <span><i className="sw sw-est" />{t('admin.room.chartEst')}</span>
        <span><i className="sw sw-dev" />{t('admin.room.chartDev')}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${t('admin.room.chartTitle')}${last ? `: ${t('admin.room.estimated', { n: last.estimated })}، ${t('admin.room.chartDev')} ${last.devices}` : ''}`}>
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line x1={PAD.side} x2={W - PAD.side} y1={sy(v)} y2={sy(v)} className="grid" />
            <text x={dir === 'rtl' ? W - PAD.side + 6 : PAD.side - 6} y={sy(v) + 4} className="axis" textAnchor={dir === 'rtl' ? 'start' : 'end'}>{v}</text>
          </g>
        ))}
        {ticks.map((m) => (
          <text key={m} x={sx(m)} y={H - 6} className="axis" textAnchor="middle">{fmt.time(`${String(Math.floor(m / 60)).padStart(2, '0')}:00`).replace(/:00/, '')}</text>
        ))}
        <path d={path('devices')} className="line-dev" />
        <path d={path('estimated')} className="line-est" />
        {last && <circle cx={sx(toMin(last.t))} cy={sy(last.estimated)} r="4" className="dot-est" />}
      </svg>
      <p className="chart-note">{t('admin.room.chartWhy')}</p>
    </figure>
  );
}
