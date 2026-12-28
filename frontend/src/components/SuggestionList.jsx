import { useLang } from '../i18n/index.jsx';

// Radio list of rooms. Native radios give keyboard and screen-reader support for free.
export default function SuggestionList({ items, value, onChange, title, hint }) {
  const { t } = useLang();
  return (
    <fieldset className="suggest">
      <legend className="section-title">{title}</legend>
      {hint && <p className="section-hint">{hint}</p>}
      <div className="suggest-list">
        {items.map((s) => {
          const meta = [
            t('loc.floor', { n: s.floor }),
            t('loc.wing', { w: s.wing }),
            t('loc.metres', { n: s.distanceM }),
            s.kind === 'cooled' ? t('count.ofCapacity', { n: s.estimated, cap: s.capacity }) : t('suggest.needsTurnOn'),
          ].join(' · ');
          return (
            <label key={s.id} className={`option${value === s.id ? ' is-selected' : ''}`}>
              <input type="radio" name="suggestion" value={s.id} checked={value === s.id} onChange={() => onChange(s.id)} />
              <span className="option-body">
                <span className="option-name">
                  {t('loc.room', { code: s.code })}
                  <span className={`tag tag-${s.kind}`}>{s.kind === 'cooled' ? t('suggest.tagCooled') : t('suggest.tagIdle')}</span>
                </span>
                <span className="option-meta">{meta}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
