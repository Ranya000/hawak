import { useEffect, useId, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi, currentSession } from '../api/client.js';
import { useLang } from '../i18n/index.jsx';
import Icon from '../components/Icon.jsx';
import './admin.css';

// Demo build only (VITE_DEMO_LOGIN=1): the two demo accounts are shown and fill the form in one tap,
// so a presentation does not stop for typing. The real system never shows a password.
const DEMO = import.meta.env.VITE_DEMO_LOGIN === '1';
const DEMO_ACCOUNTS = [
  { username: 'supervisor', password: 'Hawak@2026', role: 'supervisor' },
  { username: 'tech', password: 'Hawak@2026', role: 'technician' },
];

// Only paths inside the dashboard are accepted after sign-in.
const safeNext = (n) => (n && /^\/admin(\/|\?|$)/.test(n) && !n.startsWith('/admin/login') ? n : '/admin');

export default function LoginPage() {
  const { t, toggle } = useLang();
  const id = useId();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [username, setUsername] = useState(DEMO ? DEMO_ACCOUNTS[0].username : '');
  const [password, setPassword] = useState(DEMO ? DEMO_ACCOUNTS[0].password : '');
  const [show, setShow] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | sending
  const [error, setError] = useState(null); // { key, vars, field }
  const [lockLeft, setLockLeft] = useState(0);
  const userRef = useRef(null);
  const passRef = useRef(null);
  const submitRef = useRef(null);
  const pick = (a) => { setUsername(a.username); setPassword(a.password); setError(null); submitRef.current?.focus(); };

  useEffect(() => {
    if (!lockLeft) return undefined;
    const tm = setTimeout(() => setLockLeft((s) => s - 1), 1000);
    return () => clearTimeout(tm);
  }, [lockLeft]);

  if (currentSession() && phase === 'idle') return <Navigate to={next} replace />;

  async function submit(e) {
    e.preventDefault();
    if (!username.trim()) { setError({ key: 'login.errUser', field: 'user' }); userRef.current?.focus(); return; }
    if (!password) { setError({ key: 'login.errPass', field: 'pass' }); passRef.current?.focus(); return; }
    setPhase('sending');
    setError(null);
    try {
      await authApi.login({ username, password });
      navigate(next, { replace: true });
    } catch (err) {
      setPhase('idle');
      setPassword('');
      if (err.code === 'locked') { setLockLeft(err.retryAfter || 60); setError({ key: 'login.locked' }); }
      else if (err.code === 'bad_credentials') setError({ key: err.triesLeft <= 2 ? 'login.badFew' : 'login.bad', vars: { n: err.triesLeft } });
      else if (err.code === 'insecure_context') setError({ key: 'login.insecure' });
      else setError({ key: err.code === 'network' ? 'errors.network' : 'errors.generic' });
      passRef.current?.focus();
    }
  }

  const locked = lockLeft > 0;
  return (
    <div className="admin login-page">
      <header className="login-top">
        <span className="brand">{t('appName')}</span>
        <button type="button" className="lang" onClick={toggle} aria-label={t('langSwitchLabel')}>
          <Icon name="globe" size={16} /><span>{t('langSwitch')}</span>
        </button>
      </header>
      <main className="login-main">
        <form className="login-card" onSubmit={submit} noValidate aria-labelledby={`${id}-h`}>
          <span className="login-icon" aria-hidden="true"><Icon name="lock" size={24} /></span>
          <h1 id={`${id}-h`} className="admin-h1">{t('login.title')}</h1>
          <p className="muted small">{t('login.intro')}</p>

          {DEMO && (
            <fieldset className="demo-accounts">
              <legend className="field-label">{t('login.pick')}</legend>
              {DEMO_ACCOUNTS.map((a) => {
                const on = username === a.username && password === a.password;
                return (
                  <button key={a.username} type="button" className={`demo-account${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => pick(a)}>
                    <span className="avatar" aria-hidden="true">{t(`login.role.${a.role}`).slice(0, 1)}</span>
                    <span className="demo-account-text">
                      <b>{t(`login.role.${a.role}`)}</b>
                      <small>{t(`login.can.${a.role}`)}</small>
                    </span>
                  </button>
                );
              })}
            </fieldset>
          )}

          <div className="field">
            <label className="field-label" htmlFor={`${id}-u`}>{t('login.username')}</label>
            <input id={`${id}-u`} ref={userRef} className={`input${error?.field === 'user' ? ' has-error' : ''}`} dir="ltr"
              autoComplete="username" autoCapitalize="none" spellCheck={false} value={username}
              aria-invalid={error?.field === 'user' || undefined} aria-describedby={error?.field === 'user' ? `${id}-err` : undefined}
              onChange={(e) => { setUsername(e.target.value); setError(null); }} />
          </div>
          <div className="field">
            <label className="field-label" htmlFor={`${id}-p`}>{t('login.password')}</label>
            <div className="pass-wrap" dir="ltr">
              <input id={`${id}-p`} ref={passRef} className={`input${error?.field === 'pass' ? ' has-error' : ''}`} dir="ltr"
                type={show ? 'text' : 'password'} autoComplete="current-password" value={password}
                aria-invalid={error?.field === 'pass' || undefined} aria-describedby={error ? `${id}-err` : undefined}
                onChange={(e) => { setPassword(e.target.value); setError(null); }} />
              <button type="button" className="pass-toggle" aria-pressed={show} aria-label={t(show ? 'login.hide' : 'login.show')} onClick={() => setShow((v) => !v)}>
                <Icon name={show ? 'eyeOff' : 'eye'} size={20} />
              </button>
            </div>
          </div>

          <p id={`${id}-err`} className="field-error login-error" role="alert">
            {error && t(error.key, { ...error.vars, s: lockLeft })}
          </p>

          <button ref={submitRef} type="submit" className="btn btn-primary btn-block" disabled={phase === 'sending' || locked}>
            {phase === 'sending' ? t('login.sending') : locked ? t('login.wait', { s: lockLeft }) : t('login.submit')}
          </button>
          <p className="muted small login-note">{t('login.students')}</p>
        </form>
        <p className="muted small login-demo">{t(DEMO ? 'login.demoShown' : 'login.demoNote')}</p>
      </main>
    </div>
  );
}
