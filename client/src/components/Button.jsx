import Icon from './Icon';

const VARIANTS = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 focus-visible:outline-brand-700',
  secondary: 'bg-white text-ink-900 border border-cream-300 hover:bg-cream-50 focus-visible:outline-brand-700',
  ghost: 'text-ink-900 hover:bg-cream-200/60 focus-visible:outline-brand-700',
  link: 'text-brand-700 hover:underline focus-visible:outline-brand-700',
  danger: 'bg-out-bg text-out-fg hover:bg-brand-100 focus-visible:outline-out-fg',
  light: 'bg-cream-50 text-brand-800 hover:bg-cream-300 hover:shadow-md active:bg-cream-200 focus-visible:outline-white',
};
const SIZES = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
};

export default function Button({ variant = 'primary', size = 'md', icon, loading, disabled, className = '', children, ...rest }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap cursor-pointer transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />
      )}
      {children}
    </button>
  );
}

/** Square icon-only button (row actions: pencil, archive). */
export function IconButton({ icon, label, className = '', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-700 transition hover:bg-cream-200/70 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-700 ${className}`}
      {...rest}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}
