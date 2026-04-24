import React from 'react';

interface DashboardRowProps {
  label: string | React.ReactNode;
  value?: string | number | React.ReactNode;
  subLabel?: string;
  statusColor?: string;
  valueColor?: string;
  className?: string;
}

export default function DashboardRow({
  label,
  value,
  subLabel,
  statusColor,
  valueColor,
  className = '',
}: DashboardRowProps) {
  return (
    <div
      className={`flex items-center justify-between border-b border-gray-100 py-3 last:border-0 ${className}`}
    >
      <div className="flex flex-1 items-center gap-3">
        {statusColor && <div className={`h-3 w-3 rounded-full ${statusColor} flex-shrink-0`}></div>}
        <div className="min-w-0 flex-1">
          <div className="text-base text-gray-700">{label}</div>
          {subLabel && <div className="mt-1 text-sm text-gray-500">{subLabel}</div>}
        </div>
      </div>
      {value !== undefined && (
        <div
          className={`ml-4 flex-shrink-0 text-base font-medium ${valueColor || 'text-gray-900'}`}
        >
          {value}
        </div>
      )}
    </div>
  );
}
