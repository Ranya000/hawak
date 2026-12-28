import { Link } from 'react-router-dom';
import { useLang } from '../i18n/index.jsx';
import Status from '../components/Status.jsx';
import Button from '../components/Button.jsx';

export default function ErrorView({ error, onRetry }) {
  const { t } = useLang();
  if (error?.status === 404) {
    return (
      <>
        <Status tone="warn" title={t('errors.notFound')} detail={t('errors.notFoundHint')} />
        <Link to="/" className="btn btn-secondary btn-block"><span>{t('actions.back')}</span></Link>
      </>
    );
  }
  const network = error?.code === 'network';
  return (
    <>
      <Status tone="error" title={t(network ? 'errors.network' : 'errors.generic')} detail={network ? t('errors.networkHint') : null} />
      <Button variant="secondary" onClick={onRetry}>{t('actions.retry')}</Button>
    </>
  );
}
