import { percentOf } from './summary-lookups';

import type { HajjShareRow } from './analytics-types';

// Card #687: "Apparaten". Each visitor is counted once (first touch), so the rows
// add up to the number of visitors.

const DEVICE_LABELS: Record<string, string> = {
  mobile: 'Mobiel',
  desktop: 'Desktop',
  tablet: 'Tablet',
};

function toShareRows(
  entries: { key: string; visitors: number }[],
  labels: Record<string, string>,
): HajjShareRow[] {
  const total = entries.reduce((sum, entry) => sum + entry.visitors, 0);
  return entries.map(({ key, visitors }) => ({
    key,
    label: labels[key] ?? key,
    visitors,
    percent: percentOf(visitors, total),
  }));
}

export function toDeviceRows(devices: { device_type: string; visitors: number }[]): HajjShareRow[] {
  return toShareRows(
    devices.map((row) => ({ key: row.device_type, visitors: row.visitors })),
    DEVICE_LABELS,
  );
}
