import type { ReactNode } from 'react';

interface ChoiceCardProps {
  /** The radio group. */
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
  className?: string;
}

/** One choice of a radio group, as a button that stays pressed. */
export function ChoiceCard({ name, checked, onChange, children, className = '' }: ChoiceCardProps) {
  const look = checked ? 'border-yellow-400 bg-yellow-50' : 'border-gray-300 bg-white';
  return (
    <label
      className={`block cursor-pointer rounded-lg border-2 px-4 py-2.5 text-gray-900 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-yellow-700 hover:bg-yellow-50 ${look} ${className}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}
