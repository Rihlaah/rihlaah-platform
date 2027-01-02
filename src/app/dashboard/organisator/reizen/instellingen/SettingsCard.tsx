import { useId } from 'react';

interface SettingsCardProps {
  title: string;
  /** Shown beside the title. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

export default function SettingsCard({ title, action, children }: SettingsCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-9"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id={titleId} className="text-xl font-bold text-gray-900">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
