import { useLang } from '../i18n/index.jsx';
import AdminShell from './AdminShell.jsx';

export default function SoonPage() {
  const { t } = useLang();
  return (
    <AdminShell>
      <div className="soon">
        <h1>{t('admin.soon')}</h1>
        <p className="muted">{t('admin.soonHint')}</p>
      </div>
    </AdminShell>
  );
}
