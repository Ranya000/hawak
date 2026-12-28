import { useLang } from '../i18n/index.jsx';

export default function RoomHeading({ room }) {
  const { t } = useLang();
  return (
    <div className="room-heading">
      <p className="room-loc">
        {[t('loc.building', { n: room.building }), t('loc.floor', { n: room.floor }), t('loc.wing', { w: room.wing })].join(' · ')}
      </p>
      <h1 className="room-name">{t('loc.room', { code: room.code })}</h1>
    </div>
  );
}
