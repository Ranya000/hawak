import { useLang } from '../i18n/index.jsx';
import AdminShell from './AdminShell.jsx';

// Loading and error states shared by the admin pages.
export default function PageState({ status, data, error, reload, children, alertCount }) {
  const { t } = useLang();
  if (status === 'loading' && !data) return <AdminShell alertCount={alertCount}><div className="admin-skeleton" aria-busy="true" /></AdminShell>;
  if (!data) {
    return (
      <AdminShell alertCount={alertCount}>
        <div className="soon">
          <h1>{t(error?.code === 'network' ? 'errors.network' : 'errors.generic')}</h1>
          <button type="button" className="btn btn-secondary" onClick={() => reload()}>{t('actions.retry')}</button>
        </div>
      </AdminShell>
    );
  }
  return children;
}
