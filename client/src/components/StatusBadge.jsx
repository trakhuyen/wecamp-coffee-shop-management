// Pill badges ("Badge/Stock status", "Badge/Movement type" in Figma).
// Stock: OK green, LOW yellow, OUT red (#7). Movement: IN green, OUT red, ADJUST blue (#12).
import { STATUS_LABEL } from '../utils/stock';

const STOCK = {
  OK: 'bg-ok-bg text-ok-fg',
  LOW: 'bg-low-bg text-low-fg',
  OUT: 'bg-out-bg text-out-fg',
};
const MOVEMENT = {
  IN: ['bg-ok-bg text-ok-fg', 'In'],
  OUT: ['bg-out-bg text-out-fg', 'Out'],
  ADJUST: ['bg-info-bg text-info-fg', 'Adjust'],
};

function Pill({ tone, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider whitespace-nowrap uppercase ${tone}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}

export default function StatusBadge({ status }) {
  return <Pill tone={STOCK[status] ?? 'bg-cream-200 text-ink-500'} label={STATUS_LABEL[status] ?? status} />;
}

export function MovementBadge({ type }) {
  const [tone, label] = MOVEMENT[type] ?? ['bg-cream-200 text-ink-500', type];
  return <Pill tone={tone} label={label} />;
}
