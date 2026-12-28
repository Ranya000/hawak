import { Link } from 'react-router-dom';
import { useLang } from '../i18n/index.jsx';
import Icon from './Icon.jsx';

// Page frame for every student screen: brand, language switch, content, footer slot.
export default function Shell({ children, footer }) {
  const { t, toggle } = useLang();
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand">{t('appName')}</Link>
        <button type="button" className="lang" onClick={toggle} aria-label={t('langSwitchLabel')}>
          <Icon name="globe" size={16} />
          <span lang={t('langSwitch') === 'English' ? 'en' : 'ar'}>{t('langSwitch')}</span>
        </button>
      </header>
      <main className="content">{children}</main>
      {footer && <footer className="footer">{footer}</footer>}
    </div>
  );
}
