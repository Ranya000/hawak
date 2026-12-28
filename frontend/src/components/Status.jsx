import Icon from './Icon.jsx';

const ICONS = { on: 'snow', off: 'power', lecture: 'clock', warn: 'alert', error: 'error', closed: 'moon', ok: 'check' };

// A room state is always shown as colour + icon + words, never colour alone.
export default function Status({ tone, title, detail, live = false }) {
  return (
    <div className={`status tone-${tone}`} role={live ? 'status' : undefined}>
      <span className="status-icon"><Icon name={ICONS[tone] || 'alert'} size={24} /></span>
      <div>
        <p className="status-title">{title}</p>
        {detail && <p className="status-detail">{detail}</p>}
      </div>
    </div>
  );
}
