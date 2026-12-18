import { useEffect, useRef } from 'react';
import Icon from './Icon';

export default function Modal({ open, title, subtitle, onClose, children, footer, size = 'md' }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus the first field once when opened (not on every re-render, or typing would lose focus).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current?.();
    document.addEventListener('keydown', onKey);
    const panel = panelRef.current;
    (panel?.querySelector('.modal-body input:not([disabled]), .modal-body select, .modal-body textarea') ?? panel?.querySelector('button'))?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  const width = size === 'sm' ? 'max-w-sm' : size === 'lg' ? 'max-w-2xl' : 'max-w-xl';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink-900/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`relative flex max-h-[calc(100vh-2rem)] w-full ${width} flex-col rounded-3xl bg-white shadow-2xl`}
      >
        <div className="flex items-start justify-between gap-4 px-7 pt-6">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold text-ink-900">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>}
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="rounded-lg p-1 text-ink-500 hover:bg-cream-100" aria-label="Close">
              <Icon name="close" size={18} />
            </button>
          )}
        </div>
        <div className="modal-body overflow-y-auto px-7 py-5">{children}</div>
        {footer && <div className="flex items-center justify-end gap-3 px-7 pb-6">{footer}</div>}
      </div>
    </div>
  );
}
