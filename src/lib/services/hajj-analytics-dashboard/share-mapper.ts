import { percentOf } from './summary-lookups';

import type { HajjShareRow } from './analytics-types';

// Card #687: "Apparaten". Each visitor is counted once (first touch), so the rows add up to the
// number of visitors.

// Fixed order, like the device block of the bookings analytics page.
const DEVICE_KEYS = ['desktop', 'mobile', 'tablet'] as const;

const DEVICE_LABELS: Record<(typeof DEVICE_KEYS)[number], string> = {
  desktop: 'Desktop',
  mobile: 'Mobiel',
  tablet: 'Tablet',
};

function visitorsOfDevice(devices: { device_type: string; visitors: number }[], key: string) {
  return devices.find((row) => row.device_type === key)?.visitors ?? 0;
}

/** Always Desktop, Mobiel and Tablet, in that order; a device without visitors shows 0. */
export function toDeviceRows(devices: { device_type: string; visitors: number }[]): HajjShareRow[] {
  const total = devices.reduce((sum, row) => sum + row.visitors, 0);
  return DEVICE_KEYS.map((key) => {
    const visitors = visitorsOfDevice(devices, key);
    return { key, label: DEVICE_LABELS[key], visitors, percent: percentOf(visitors, total) };
  });
}
