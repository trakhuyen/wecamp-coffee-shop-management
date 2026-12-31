// #14 Hero card of the dashboard ("Good morning!"): how many items need restocking + quick actions.
import { Link } from 'react-router-dom';
import Button from '../Button';
import Icon from '../Icon';

function greeting(date) {
  const h = date.getHours();
  if (h < 12) return 'Good morning!';
  if (h < 18) return 'Good afternoon!';
  return 'Good evening!';
}

export default function GreetingCard({ alerts, onRestock }) {
  const now = new Date();
  const label = `${now.toLocaleDateString('en-GB', { weekday: 'long' })} · ${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}`;
  const count = alerts.length;

  return (
    <section className="relative overflow-hidden rounded-3xl bg-brand-700 px-7 py-6 text-white">
      <div className="pointer-events-none absolute -top-16 -right-10 hidden h-64 w-64 rounded-full bg-brand-800 sm:block" aria-hidden="true" />
      <Icon name="cup" size={64} strokeWidth={1.2} className="absolute top-8 right-10 hidden text-cream-100/90 sm:block" />
      <div className="relative max-w-md">
        <p className="text-[11px] font-medium tracking-wider text-white/75 uppercase">{label}</p>
        <h2 className="mt-1 text-3xl font-semibold">{greeting(now)}</h2>
        <p className="mt-1.5 text-sm text-white/85">
          {count === 0
            ? 'All ingredients have enough stock. Nothing to restock today.'
            : `${count} ingredient${count === 1 ? ' needs' : 's need'} attention before opening.`}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {count > 0 ? (
            <>
              {/* Opens the Stock in form prefilled with the most urgent item (OUT first). */}
              {onRestock && (
                <Button variant="light" onClick={() => onRestock(alerts[0])} title={`Stock in ${alerts[0].name}`}>
                  Restock now
                </Button>
              )}
              <a
                href="#restock-alerts"
                className={
                  onRestock
                    ? 'rounded-lg px-4 py-2 text-sm font-medium text-white hover:bg-white/10'
                    : 'inline-flex h-10 items-center rounded-lg bg-cream-50 px-4 text-sm font-medium text-brand-800 transition hover:bg-cream-300 hover:shadow-md active:bg-cream-200'
                }
              >
                See alerts
              </a>
            </>
          ) : (
            <>
              <Link to="/inventory" className="inline-flex h-10 items-center rounded-lg bg-cream-50 px-4 text-sm font-medium text-brand-800 transition hover:bg-cream-300 hover:shadow-md active:bg-cream-200">
                View inventory
              </Link>
              <Link to="/history" className="rounded-lg px-4 py-2 text-sm font-medium text-white hover:bg-white/10">
                History
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
