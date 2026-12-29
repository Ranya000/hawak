import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';

const ICON = { wing: 'snow', lecture: 'clock', student: 'snow', precool: 'snow', manual: 'hand', off: 'power', manualOff: 'hand', emptyOn: 'alert', noData: 'alert', failed: 'error' };

export function tileLine(t, fmt, s) {
  switch (s.kind) {
    case 'lecture': return t('admin.tile.lecture');
    case 'off': return s.next ? t('admin.tile.offNext', { time: fmt.time(s.next) }) : t('admin.tile.off');
    case 'emptyOn': return t('admin.tile.emptyOn', { n: s.offIn });
    default: return t(`admin.tile.${s.kind}`);
  }
}

export default function RoomTile({ room, selected, onOpen }) {
  const { t, fmt } = useLang();
  const s = room.status;
  const showCount = room.estimated !== null && (room.ac === 'on' || room.estimated > 0);
  const line = tileLine(t, fmt, s);
  return (
    <button
      type="button"
      className={`tile tile-${s.tone}${selected ? ' is-selected' : ''}`}
      onClick={() => onOpen(room.id)}
      aria-label={`${t('loc.room', { code: room.code })}: ${line}${showCount ? `، ${t('admin.tile.count', { n: room.estimated, cap: room.capacity })}` : ''}`}
      aria-haspopup="dialog"
    >
      <span className="tile-head">
        <b>{room.code}</b>
        <Icon name={ICON[s.kind]} size={16} />
      </span>
      <span className="tile-line">{line}</span>
      <span className="tile-count">{showCount ? t('admin.tile.count', { n: room.estimated, cap: room.capacity }) : '\u00A0'}</span>
    </button>
  );
}
