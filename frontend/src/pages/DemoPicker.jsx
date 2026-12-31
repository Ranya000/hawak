import { Link } from 'react-router-dom';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import { resetDemo } from '../api/client.js';

// Online demo only (VITE_DEMO=1): one QR code per scenario, with its name above it.
// Scanning one with a phone opens that room, as a door sign would; tapping opens it here.
// The main stories come first. The codes are in public/demo-qr and point at the online site.
export const DEMO = import.meta.env.VITE_DEMO === '1';

const MAIN = [
  { room: '6-2A02', key: 'emptySuggest' },
  { room: '7-2B03', key: 'wing' },
];
const MORE = [
  { room: '6-2B04', key: 'precool' },
  { room: '6-2A05', key: 'acOn' },
  { room: '6-2A01', key: 'lectureNow' },
  { room: '7-2A01', key: 'wingCooled' },
];

function Scenario({ s, n, big }) {
  const { t } = useLang();
  return (
    <li className={`demo-qr${big ? ' is-main' : ''}`}>
      <span className="demo-qr-n">{t('demo.scenario', { n })}</span>
      <b className="demo-qr-title">{t(`demo.s.${s.key}.title`)}</b>
      <span className="demo-qr-story">{t(`demo.s.${s.key}.story`)}</span>
      <img src={`${import.meta.env.BASE_URL}demo-qr/${s.room}.svg`} alt={t('demo.qrAlt', { place: t(`demo.s.${s.key}.place`) })} width="180" height="180" />
      <span className="demo-qr-place">{t(`demo.s.${s.key}.place`)}</span>
      <Link to={`/r/${s.room}`} className="link demo-qr-open">{t('demo.open')} <Icon name="forward" size={16} /></Link>
    </li>
  );
}

export default function DemoPicker() {
  const { t } = useLang();
  return (
    <section className="demo" aria-labelledby="demo-h">
      <div className="demo-head">
        <h2 id="demo-h" className="section-title">{t('demo.title')}</h2>
        <p className="muted small">{t('demo.intro')}</p>
      </div>
      <ul className="demo-grid">{MAIN.map((s, i) => <Scenario key={s.key} s={s} n={i + 1} big />)}</ul>
      <h3 className="demo-sub">{t('demo.more')}</h3>
      <ul className="demo-grid">{MORE.map((s, i) => <Scenario key={s.key} s={s} n={MAIN.length + i + 1} />)}</ul>
      <button type="button" className="link demo-reset" onClick={() => resetDemo().finally(() => window.location.reload())}>
        <Icon name="timer" size={16} /> {t('demo.reset')}
      </button>
    </section>
  );
}
