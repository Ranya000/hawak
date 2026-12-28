import { useLang } from '../i18n/index.jsx';
import Button from '../components/Button.jsx';
import Icon from '../components/Icon.jsx';

export default function GoToView({ target, onBack }) {
  const { t } = useLang();
  return (
    <>
      <div className="center">
        <span className="center-badge tone-on"><Icon name="forward" size={30} className="flip-ltr" /></span>
        <p className="muted">{t('goto.label')}</p>
        <h1 className="center-title big">{t('loc.room', { code: target.code })}</h1>
        <p>{[t('loc.floor', { n: target.floor }), t('loc.wing', { w: target.wing }), t('loc.metres', { n: target.distanceM })].join(' · ')}</p>
        {target.kind === 'cooled' && (
          <p className="pill-note">{t('count.nowIn', { n: target.estimated })}</p>
        )}
        {target.kind === 'idle' && <p className="pill-note">{t('goto.idleHint')}</p>}
        <p className="muted small">{t('goto.routeLater')}</p>
        <p className="thanks">{t('goto.thanks')}</p>
      </div>
      <Button variant="secondary" onClick={onBack}>{t('actions.back')}</Button>
    </>
  );
}
