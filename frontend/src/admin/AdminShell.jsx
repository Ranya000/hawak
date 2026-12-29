import { NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi, guardedAdminApi as adminApi } from '../api/client.js';
import { useSession } from './auth.jsx';
import { useLoad } from './useAdmin.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import './admin.css';

const SECTIONS = ['monitor', 'alerts', 'reports', 'settings'];
const BUILDINGS = [6, 7];
const WING_BUILDINGS = [7]; // one AC unit per wing

export default function AdminShell({ children, alertCount }) {
  const { t, toggle } = useLang();
  const session = useSession();
  const navigate = useNavigate();
  const role = session?.user.role;
  const logout = async () => { await authApi.logout(); navigate('/admin/login', { replace: true }); };
  const [params, setParams] = useSearchParams();
  const building = params.get('b') || '6';
  const qs = `?b=${building}`;
  // Pages that do not load the building themselves still show how many alerts are open.
  const own = useLoad(() => (alertCount === undefined ? adminApi.getAlerts(building) : Promise.resolve(null)), [building, alertCount === undefined], 30000);
  const count = alertCount ?? own.data?.counts.open ?? 0;

  return (
    <div className="admin">
      <header className="admin-bar">
        <span className="brand">{t('appName')}</span>
        <nav className="admin-nav" aria-label={t('admin.title')}>
          {SECTIONS.map((s) => (
            <NavLink key={s} to={`/admin/${s === 'monitor' ? '' : s}${qs}`} end className={({ isActive }) => `admin-nav-item${isActive ? ' is-active' : ''}`}>
              {t(`admin.nav.${s}`)}
              {s === 'alerts' && count > 0 && <span className="count-badge">{count}</span>}
            </NavLink>
          ))}
        </nav>
        <span className="spacer" />
        <label className="select-wrap">
          <span className="visually-hidden">{t('admin.buildingSelect')}</span>
          <select value={building} onChange={(e) => { params.set('b', e.target.value); params.delete('room'); setParams(params); }}>
            {BUILDINGS.map((b) => <option key={b} value={b}>{t(WING_BUILDINGS.includes(b) ? 'admin.buildingWing' : 'loc.building', { n: b })}</option>)}
          </select>
        </label>
        <button type="button" className="lang" onClick={toggle} aria-label={t('langSwitchLabel')}>
          <Icon name="globe" size={16} /><span>{t('langSwitch')}</span>
        </button>
        <span className="admin-user">
          <span className="avatar" aria-hidden="true">{t(`login.role.${role}`).slice(0, 1)}</span>
          <span><b>{t(`login.role.${role}`)}</b><small>{session?.user.username} · {t('admin.demo')}</small></span>
        </span>
        <button type="button" className="lang" onClick={logout}>
          <Icon name="logout" size={16} /><span>{t('login.logout')}</span>
        </button>
      </header>
      <main className="admin-main">{children}</main>
    </div>
  );
}
