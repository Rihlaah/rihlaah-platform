import { useId } from 'react';

import type { ReactNode } from 'react';

export interface HajjDialogLine {
  id: string;
  name: ReactNode;
  /** At the end of the line: the number, or why someone is left out. */
  note?: ReactNode;
}

interface HajjDialogListProps {
  title: ReactNode;
  lines: HajjDialogLine[];
  /** Grey, for who or what is left out. */
  isMuted?: boolean;
  /** Which part of a line names a person, to hide it in session replays. */
  personal?: 'name' | 'note';
  children?: ReactNode;
}

/** Card #764: a titled list in a dialog; a long one scrolls inside its box. */
export default function HajjDialogList(props: HajjDialogListProps) {
  const { title, lines, isMuted = false, personal = 'name', children } = props;
  const titleId = useId();
  const box = isMuted ? 'bg-gray-50 text-gray-700' : 'border border-gray-200 text-gray-900';
  return (
    <section>
      <h3 id={titleId} className="mb-2 text-sm font-semibold text-gray-700">
        {title}
      </h3>
      {lines.length > 0 && (
        <ul
          tabIndex={0}
          aria-labelledby={titleId}
          className={`max-h-56 divide-y divide-gray-200 overflow-y-auto rounded-lg ${box}`}
        >
          {lines.map((line) => (
            <li key={line.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-2.5">
              <span className="min-w-0 font-medium" data-ph-mask={personal === 'name' || undefined}>
                {line.name}
              </span>
              <span className="text-gray-600" data-ph-mask={personal === 'note' || undefined}>
                {line.note}
              </span>
            </li>
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
