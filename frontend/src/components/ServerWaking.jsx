import { useEffect, useState } from 'react';
import { serverStatus } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';

// Shown while the free server wakes up (it sleeps when nobody uses it).
export default function ServerWaking() {
  const { t } = useLang();
  const [waking, setWaking] = useState(serverStatus.waking);
  useEffect(() => {
    serverStatus.listeners.add(setWaking);
    return () => serverStatus.listeners.delete(setWaking);
  }, []);
  if (!waking) return null;
  return <div className="server-waking" role="status">{t('serverWaking')}</div>;
}
