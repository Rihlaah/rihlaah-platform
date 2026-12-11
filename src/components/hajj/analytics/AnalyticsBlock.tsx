import SectionTitle from '@/components/layout/SectionTitle';

import type { ReactNode } from 'react';

interface AnalyticsBlockProps {
  title: string;
  /** One plain sentence: what the organiser sees in this block. */
  explanation: string;
  children: ReactNode;
}

// Card #687: the frame of every block: a title, one grey sentence and the content.
export default function AnalyticsBlock({ title, explanation, children }: AnalyticsBlockProps) {
  return (
    <section aria-label={title} className="rounded-xl bg-white p-4 shadow-sm sm:p-6">
      <SectionTitle title={title} className="mb-1" />
      <p className="mb-5 text-base text-gray-600">{explanation}</p>
      {children}
    </section>
  );
}
