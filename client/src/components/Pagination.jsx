const btn =
  'h-9 rounded-lg border border-cream-300 bg-white px-4 text-sm font-medium text-ink-900 transition hover:bg-cream-50 disabled:cursor-not-allowed disabled:opacity-40';

/** "Showing 11–20 of 42" for a server page. */
export function rangeText({ page, limit, total }, noun = '') {
  if (!total) return `0 ${noun}`.trim();
  const start = (page - 1) * limit + 1;
  return `Showing ${start}–${Math.min(page * limit, total)} of ${total}${noun ? ` ${noun}` : ''}`;
}

/** Footer row: summary text on the left, Previous / Next on the right (server-side paging). */
export default function Pagination({ summary, page, pages, onPage }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-200 px-5 py-3.5">
      <p className="text-xs text-ink-500">{summary}</p>
      {pages > 1 && (
        <nav className="flex items-center gap-2" aria-label="Pagination">
          <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          <span className="px-1 text-xs text-ink-500 tabular-nums">
            {page} / {pages}
          </span>
          <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
