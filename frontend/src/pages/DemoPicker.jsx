import { Link } from 'react-router-dom';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';

// Online demo only (VITE_DEMO=1): the scenarios of the QR signs, so a presentation starts in one tap.
// The main stories come first; the others show the remaining screens.
export const DEMO = import.meta.env.VITE_DEMO === '1';

const MAIN = [
  { to: '/r/6-2A02', key: 'emptySuggest', icon: 'snow' },
  { to: '/r/7-2B03', key: 'wing', icon: 'users' },
  { to: '/admin', key: 'admin', icon: 'lock' },
];
const MORE = [
  { to: '/r/6-2B04', key: 'precool', icon: 'clock' },
  { to: '/r/6-2A05', key: 'acOn', icon: 'check' },
  { to: '/r/6-2A01', key: 'lectureNow', icon: 'clock' },
  { to: '/r/7-2A01', key: 'wingCooled', icon: 'snow' },
];

function Card({ s, big }) {
  const { t } = useLang();
  return (
    <li>
      <Link to={s.to} className={`demo-card${big ? ' is-main' : ''}`}>
        <span className="demo-card-icon" aria-hidden="true"><Icon name={s.icon} size={big ? 22 : 18} /></span>
        <span className="demo-card-text">
          <span className="demo-card-place">{t(`demo.s.${s.key}.place`)}</span>
          <b>{t(`demo.s.${s.key}.title`)}</b>
          <span className="demo-card-story">{t(`demo.s.${s.key}.story`)}</span>
        </span>
        <Icon name="forward" size={18} />
      </Link>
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
      <ul className="demo-list">{MAIN.map((s) => <Card key={s.key} s={s} big />)}</ul>
      <h3 className="demo-sub">{t('demo.more')}</h3>
      <ul className="demo-list">{MORE.map((s) => <Card key={s.key} s={s} />)}</ul>
      <button type="button" className="link demo-reset" onClick={() => window.location.reload()}>
        <Icon name="timer" size={16} /> {t('demo.reset')}
      </button>
    </section>
  );
}
