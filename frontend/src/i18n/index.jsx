import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import ar from './ar.js';
import en from './en.js';

const DICTS = { ar, en };
const STORAGE_KEY = 'hawak.lang';
const LangContext = createContext(null);

function initialLang() {
  const saved = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY);
  return saved === 'en' || saved === 'ar' ? saved : 'ar';
}

export function LangProvider({ children }) {
  const [lang, setLang] = useState(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = DICTS[lang].appName;
    localStorage.setItem(STORAGE_KEY, lang);
  }, [lang]);

  const t = useCallback(
    (key, vars = {}) => {
      const entry = key.split('.').reduce((o, k) => (o ? o[k] : undefined), DICTS[lang]);
      if (typeof entry === 'function') return entry(vars);
      if (typeof entry !== 'string') return key;
      return entry.replace(/\{(\w+)\}/g, (_, v) => (vars[v] ?? `{${v}}`));
    },
    [lang],
  );

  const fmt = useMemo(() => {
    const locale = lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
    const timeFmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: true });
    return {
      // "HH:MM" -> "10:00 ص" / "10:00 am"
      time: (hhmm) => {
        const [h, m] = hhmm.split(':').map(Number);
        return timeFmt.format(new Date(2000, 0, 1, h, m));
      },
    };
  }, [lang]);

  const value = useMemo(
    () => ({ lang, dir: lang === 'ar' ? 'rtl' : 'ltr', setLang, toggle: () => setLang((l) => (l === 'ar' ? 'en' : 'ar')), t, fmt }),
    [lang, t, fmt],
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
