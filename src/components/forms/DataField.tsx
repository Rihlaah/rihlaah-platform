import React from 'react';

interface DataFieldProps {
  label: string;
  value: string | React.ReactNode;
  className?: string;
}

export default function DataField({ label, value, className = '' }: DataFieldProps) {
  return (
    <div className={className}>
      <label className="mb-1 block text-lg font-bold text-gray-900">{label}</label>
      <div className="block text-base font-medium break-words text-gray-900">{value}</div>
    </div>
  );
}
