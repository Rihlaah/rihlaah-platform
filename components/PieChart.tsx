'use client';

import React from 'react';

interface PieChartProps {
  data: Array<{
    label: string;
    value: number;
    color: string;
  }>;
  size?: number;
  showLegend?: boolean;
  hideFromLegend?: string[]; // Array of labels to hide from legend
}

export default function PieChart({
  data,
  size = 200,
  showLegend = true,
  hideFromLegend = [],
}: PieChartProps) {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center"
        style={{ width: size, height: size }}
      >
        <div className="text-lg-custom text-gray-400">Geen data beschikbaar</div>
      </div>
    );
  }

  let cumulativePercentage = 0;

  const segments = data.map((item, index) => {
    const percentage = (item.value / total) * 100;
    const startAngle = (cumulativePercentage / 100) * 360;
    const endAngle = ((cumulativePercentage + percentage) / 100) * 360;

    cumulativePercentage += percentage;

    // Calculate path for SVG arc
    const radius = size / 2 - 10;
    const centerX = size / 2;
    const centerY = size / 2;

    const startAngleRad = (startAngle - 90) * (Math.PI / 180);
    const endAngleRad = (endAngle - 90) * (Math.PI / 180);

    const x1 = centerX + radius * Math.cos(startAngleRad);
    const y1 = centerY + radius * Math.sin(startAngleRad);
    const x2 = centerX + radius * Math.cos(endAngleRad);
    const y2 = centerY + radius * Math.sin(endAngleRad);

    const largeArcFlag = percentage > 50 ? 1 : 0;

    const pathData = [
      `M ${centerX} ${centerY}`,
      `L ${x1} ${y1}`,
      `A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2}`,
      'Z',
    ].join(' ');

    return <path key={index} d={pathData} fill={item.color} stroke="white" strokeWidth="2" />;
  });

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} className="mb-4">
        {segments}
      </svg>

      {showLegend && (
        <div
          className={`space-y-1 ${data.filter((item) => !hideFromLegend.includes(item.label)).length > 3 ? 'grid grid-cols-2 gap-x-4 gap-y-1' : ''}`}
        >
          {data
            .filter((item) => !hideFromLegend.includes(item.label))
            .map((item, index) => (
              <div key={index} className="flex items-center space-x-1">
                <div
                  className="h-2 w-2 flex-shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                ></div>
                <span className="truncate text-xs text-gray-700">
                  {item.label}: {item.value}
                </span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
