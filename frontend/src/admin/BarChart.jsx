// Simple hourly bar chart. Bars are drawn in SVG; numbers are real text so they stay readable.
export default function BarChart({ data, max, label, valueKey, formatHour, tone = 'primary' }) {
  const w = 560;
  const h = 170;
  const pad = { top: 22, bottom: 26 };
  const n = data.length || 1;
  const slot = w / n;
  const bw = Math.min(34, slot * 0.62);
  const top = Math.max(1, max ?? Math.max(...data.map((d) => d[valueKey]), 1));
  const y = (v) => pad.top + (h - pad.top - pad.bottom) * (1 - v / top);
  return (
    <figure className="chart">
      <figcaption className="chart-title">{label}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}: ${data.map((d) => `${formatHour(d.hour)} ${d[valueKey]}`).join('، ')}`}>
        <line className="grid" x1="0" x2={w} y1={y(0)} y2={y(0)} />
        {data.map((d, i) => {
          // In RTL the first hour sits on the right, like the rest of the page.
          const x = (document.documentElement.dir === 'rtl' ? w - (i + 1) * slot : i * slot) + (slot - bw) / 2;
          return (
            <g key={d.hour}>
              <rect className={`bar bar-${tone}`} x={x} y={y(d[valueKey])} width={bw} height={Math.max(0, y(0) - y(d[valueKey]))} rx="4" />
              <text className="bar-val" x={x + bw / 2} y={y(d[valueKey]) - 6} textAnchor="middle">{d[valueKey]}</text>
              <text className="axis" x={x + bw / 2} y={h - 8} textAnchor="middle">{formatHour(d.hour)}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
