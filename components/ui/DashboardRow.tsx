import React from 'react'

interface DashboardRowProps {
  label: string | React.ReactNode
  value?: string | number | React.ReactNode
  subLabel?: string
  statusColor?: string
  valueColor?: string
  className?: string
}

export default function DashboardRow({ 
  label, 
  value, 
  subLabel, 
  statusColor, 
  valueColor,
  className = '' 
}: DashboardRowProps) {
  return (
    <div className={`flex justify-between items-center py-3 border-b border-gray-100 last:border-0 ${className}`}>
      <div className="flex items-center gap-3 flex-1">
        {statusColor && (
          <div className={`w-3 h-3 rounded-full ${statusColor} flex-shrink-0`}></div>
        )}
        <div className="flex-1 min-w-0">
          <div className="text-base text-gray-700">
            {label}
          </div>
          {subLabel && (
            <div className="text-sm text-gray-500 mt-1">
              {subLabel}
            </div>
          )}
        </div>
      </div>
      {value !== undefined && (
        <div className={`text-base font-medium ml-4 flex-shrink-0 ${valueColor || 'text-gray-900'}`}>
          {value}
        </div>
      )}
    </div>
  )
}

