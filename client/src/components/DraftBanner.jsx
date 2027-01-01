import Icon from './Icon';

/**
 * Subtle inline notice shown when unsaved form values are restored from sessionStorage.
 */
export default function DraftBanner({ visible, onDiscard, className = '' }) {
  if (!visible) return null;

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info-fg/15 bg-info-bg/75 px-3.5 py-2.5 text-xs text-info-fg ${className}`.trim()}
    >
      <span className="flex items-center gap-2 font-medium">
        <Icon name="history" size={15} />
        <span>Unsaved draft restored</span>
      </span>
      {onDiscard && (
        <button
          type="button"
          onClick={onDiscard}
          className="cursor-pointer rounded-md px-2 py-0.5 font-semibold text-info-fg underline decoration-info-fg/50 underline-offset-2 transition hover:bg-white/60 hover:decoration-info-fg"
        >
          Discard draft
        </button>
      )}
    </div>
  );
}
