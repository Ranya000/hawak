import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLang } from '../i18n/index.jsx';
import Shell from '../components/Shell.jsx';
import Button from '../components/Button.jsx';
import DemoPicker, { DEMO } from './DemoPicker.jsx';

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const normalise = (s) => s.trim().toUpperCase().replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d));

// Fallback when the QR code cannot be scanned: type the building and room.
export default function Home() {
  const { t } = useLang();
  const navigate = useNavigate();
  const id = useId();
  const [building, setBuilding] = useState('');
  const [room, setRoom] = useState('');
  const [errors, setErrors] = useState({});

  function submit(e) {
    e.preventDefault();
    const b = normalise(building);
    const r = normalise(room);
    const next = {};
    if (!/^\d{1,3}$/.test(b)) next.building = t('home.errBuilding');
    if (!/^\d[A-Z]\d{2}$/.test(r)) next.room = t('home.errRoom');
    setErrors(next);
    if (!Object.keys(next).length) navigate(`/r/${b}-${r}`);
  }

  return (
    <Shell>
      <div className="hero">
        <h1 className="hero-title">{t('home.title')}</h1>
        <p className="muted">{t('home.intro')}</p>
      </div>
      {DEMO && <DemoPicker />}
      {DEMO && <h2 className="section-title">{t('demo.orType')}</h2>}
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-b`}>{t('home.building')}</label>
          <input id={`${id}-b`} className={`input${errors.building ? ' has-error' : ''}`} inputMode="numeric" autoComplete="off"
            value={building} onChange={(e) => setBuilding(e.target.value)} aria-invalid={Boolean(errors.building)} aria-describedby={`${id}-be`} />
          {errors.building && <p id={`${id}-be`} className="field-error">{errors.building}</p>}
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-r`}>{t('home.room')}</label>
          <input id={`${id}-r`} className={`input ltr-value${errors.room ? ' has-error' : ''}`} autoComplete="off" autoCapitalize="characters"
            value={room} onChange={(e) => setRoom(e.target.value)} aria-invalid={Boolean(errors.room)} aria-describedby={`${id}-rh`} />
          <p id={`${id}-rh`} className={errors.room ? 'field-error' : 'field-help'}>{errors.room || t('home.roomHelp')}</p>
        </div>
        <Button type="submit">{t('home.submit')}</Button>
      </form>
    </Shell>
  );
}
