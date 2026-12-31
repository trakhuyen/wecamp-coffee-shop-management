/** On / off toggle. `label` is read by screen readers; pass `children` to also show text next to it. */
export default function Switch({ checked, onChange, label, disabled, children }) {
  const button = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? 'bg-brand-700' : 'bg-ink-400'
      }`}
    >
      <span className={`h-5 w-5 rounded-full bg-white shadow transition ${checked ? 'translate-x-[1.375rem]' : 'translate-x-0.5'}`} />
    </button>
  );
  if (!children) return button;
  return (
    <div className="flex items-start gap-3">
      {button}
      <div className="text-sm">{children}</div>
    </div>
  );
}
