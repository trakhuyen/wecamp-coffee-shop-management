// Labelled form field with inline error (NFR6: labelled, keyboard friendly).
export default function FormField({ id, label, required, error, hint, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink-900">
        {label}
        {required && <span aria-hidden="true" className="text-out-fg"> *</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-out-fg">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-ink-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export const inputClass = (hasError, width = 'w-full') =>
  `h-11 ${width} rounded-xl border bg-white px-3.5 text-sm text-ink-900 placeholder:text-ink-400 outline-none transition focus:ring-2 disabled:bg-cream-50 disabled:text-ink-500 ${
    hasError ? 'border-out-fg/60 focus:ring-out-bg' : 'border-cream-300 focus:border-brand-500 focus:ring-brand-100'
  }`;

/** Native <select> styled like the Figma "Select" component (chevron on the right). */
export const selectClass = (hasError, width = 'w-full') => `${inputClass(hasError, width)} appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='%234a3833' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' viewBox='0 0 24 24'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")] bg-[length:16px] bg-[right_0.9rem_center] bg-no-repeat pr-10`;
