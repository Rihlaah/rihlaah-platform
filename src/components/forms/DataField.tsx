import React from 'react';

interface DataFieldProps {
  label: string;
  value: string | React.ReactNode;
  className?: string;
  /** The value names a person or says something about them: hidden in session replays. */
  isPersonal?: boolean;
}

export default function DataField({ label, value, className = '', isPersonal }: DataFieldProps) {
  return (
    <div className={className}>
      <label className="mb-1 block text-lg font-bold text-gray-900">{label}</label>
      <div
        className="block text-base font-medium break-words text-gray-900"
        data-ph-mask={isPersonal || undefined}
      >
        {value}
      </div>
    </div>
  );
}
