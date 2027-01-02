import type { ReactNode } from 'react';

interface WizardCardProps {
  children: ReactNode;
  /** Names the card for a screen reader. */
  label?: string;
  className?: string;
}

export function WizardCard({ children, label, className = '' }: WizardCardProps) {
  return (
    <section
      aria-label={label}
      className={`rounded-xl border border-gray-200 bg-white p-4 sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}
