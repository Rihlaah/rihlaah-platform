import type { ReactNode } from 'react';

const BADGES = {
  blue: 'bg-blue-100 text-blue-800',
  yellow: 'bg-amber-100 text-amber-900',
  grey: 'bg-gray-100 text-gray-800',
  red: 'bg-red-100 text-red-800',
};

interface HajjPersonLineProps {
  name: string;
  description: ReactNode;
  badge: string;
  tone: keyof typeof BADGES;
  /** Warnings under the description. */
  children?: ReactNode;
}

/** Card #764: one traveller in the conversion dialog. */
export default function HajjPersonLine(props: HajjPersonLineProps) {
  const { name, description, badge, tone, children } = props;
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="font-medium text-gray-900" data-ph-mask>
          {name}
        </p>
        {/* Age, relation and the like: about this person. */}
        <p className="text-sm text-gray-600" data-ph-mask>
          {description}
        </p>
        {children}
      </div>
      <span
        className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${BADGES[tone]}`}
      >
        {badge}
      </span>
    </li>
  );
}
