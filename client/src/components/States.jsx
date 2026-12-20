import Icon from './Icon';

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-500" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
      {label}
    </div>
  );
}

export function EmptyState({ icon = 'box', title, hint, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="mb-1 flex h-11 w-11 items-center justify-center rounded-full bg-cream-100 text-brand-700">
        <Icon name={icon} size={20} />
      </span>
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {hint && <p className="max-w-sm text-sm text-ink-500">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center" role="alert">
      <p className="text-sm font-semibold text-out-fg">Could not load data</p>
      <p className="text-sm text-ink-500">{error?.message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="text-sm font-medium text-brand-700 hover:underline">
          Try again
        </button>
      )}
    </div>
  );
}

/** White rounded card used for every panel in the Figma screens. */
export function Card({ as: Tag = 'section', className = '', children, ...rest }) {
  return (
    <Tag className={`rounded-3xl bg-white shadow-[0_2px_12px_rgba(90,22,27,0.05)] ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
