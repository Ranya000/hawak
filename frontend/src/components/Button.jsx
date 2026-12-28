import Icon from './Icon.jsx';

export default function Button({ variant = 'primary', icon, iconEnd, block = true, busy = false, children, ...rest }) {
  return (
    <button
      type="button"
      className={`btn btn-${variant}${block ? ' btn-block' : ''}`}
      aria-busy={busy || undefined}
      disabled={busy || rest.disabled}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      <span>{children}</span>
      {iconEnd && <Icon name={iconEnd} className="flip-ltr" />}
    </button>
  );
}
