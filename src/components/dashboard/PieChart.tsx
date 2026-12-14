'use client';

import React from 'react';
import { useTranslations } from 'next-intl';

interface PieChartDataItem {
  label: string;
  value: number;
  color: string;
}

interface PieChartProps {
  data: PieChartDataItem[];
  size?: number;
  showLegend?: boolean;
  hideFromLegend?: string[];
}

function buildSegmentPath({
  centerX,
  centerY,
  radius,
  startAngle,
  endAngle,
  percentage,
}: {
  centerX: number;
  centerY: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  percentage: number;
}): string {
  const startAngleRad = (startAngle - 90) * (Math.PI / 180);
  const endAngleRad = (endAngle - 90) * (Math.PI / 180);
  const x1 = centerX + radius * Math.cos(startAngleRad);
  const y1 = centerY + radius * Math.sin(startAngleRad);
  const x2 = centerX + radius * Math.cos(endAngleRad);
  const y2 = centerY + radius * Math.sin(endAngleRad);
  const largeArcFlag = percentage > 50 ? 1 : 0;

  return `M ${centerX} ${centerY} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
}

function PieChartLegend({ items }: { items: PieChartDataItem[] }) {
  return (
    <div className={`space-y-1 ${items.length > 3 ? 'grid grid-cols-2 gap-x-4 gap-y-1' : ''}`}>
      {items.map((item, index) => (
        <div key={index} className="flex items-center space-x-1 rtl:space-x-reverse">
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
  );
}

function buildChartSegments({
  data,
  total,
  centerX,
  centerY,
  radius,
}: {
  data: PieChartDataItem[];
  total: number;
  centerX: number;
  centerY: number;
  radius: number;
}) {
  const cumulativePercentages = data.reduce<number[]>((acc, item) => {
    const prev = acc.length > 0 ? acc[acc.length - 1] : 0;
    acc.push(prev + (item.value / total) * 100);
    return acc;
  }, []);

  return data.map((item, index) => {
    const percentage = (item.value / total) * 100;
    const startCumulative = index === 0 ? 0 : cumulativePercentages[index - 1];
    const startAngle = (startCumulative / 100) * 360;
    const endAngle = ((startCumulative + percentage) / 100) * 360;

    const pathData = buildSegmentPath({
      centerX,
      centerY,
      radius,
      startAngle,
      endAngle,
      percentage,
    });
    return <path key={index} d={pathData} fill={item.color} stroke="white" strokeWidth="2" />;
  });
}

export default function PieChart({
  data,
  size = 200,
  showLegend = true,
  hideFromLegend = [],
}: PieChartProps) {
  const translate = useTranslations('common.chart');
  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center"
        style={{ width: size, height: size }}
      >
        <div className="text-lg-custom text-gray-400">{translate('noData')}</div>
      </div>
    );
  }

  const radius = size / 2 - 10;
  const centerX = size / 2;
  const centerY = size / 2;
  const segments = buildChartSegments({ data, total, centerX, centerY, radius });
  const legendItems = data.filter((item) => !hideFromLegend.includes(item.label));

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size} className="mb-4">
        {segments}
      </svg>
      {showLegend && <PieChartLegend items={legendItems} />}
    </div>
  );
}
