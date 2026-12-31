import Link from 'next/link';

export interface HajjPill {
  key: string;
  href: string;
  label: string;
  count: number;
  isChosen: boolean;
}

const PILL =
  'inline-flex items-center gap-2 rounded-full border px-4 py-2 font-medium whitespace-nowrap';
const CHOSEN = 'border-gray-900 bg-gray-900 text-white';
const OTHER = 'border-gray-200 bg-white text-gray-900 hover:bg-gray-50';

/** Cards #764 and #860: the filter pills above a list, each with how many there are. */
export default function HajjPillTabs({ label, pills }: { label: string; pills: HajjPill[] }) {
  return (
    <nav aria-label={label} className="mb-6 flex flex-wrap gap-2">
      {pills.map(({ key, href, label: text, count, isChosen }) => (
        <Link
          key={key}
          href={href}
          aria-current={isChosen ? 'page' : undefined}
          className={`${PILL} ${isChosen ? CHOSEN : OTHER}`}
        >
          {text}
          <span
            className={`min-w-6 rounded-full px-1.5 text-center text-sm ${isChosen ? 'text-on-brand bg-yellow-400' : 'bg-gray-100 text-gray-700'}`}
          >
            {count}
          </span>
        </Link>
      ))}
    </nav>
  );
}
