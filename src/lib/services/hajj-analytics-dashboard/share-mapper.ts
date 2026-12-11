import { percentOf } from './summary-lookups';

import type { HajjShareRow } from './analytics-types';

// Card #687: "Herkomst" and "Apparaten". Each visitor is counted once (first touch), so the rows
// add up to the number of visitors.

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

const SOURCE_KEYS = ['direct', 'whatsapp', 'google', 'social', 'website', 'other'] as const;

const SOURCE_LABELS: Record<(typeof SOURCE_KEYS)[number], string> = {
  direct: 'Direct',
  whatsapp: 'WhatsApp',
  google: 'Google',
  social: 'Social media',
  website: 'Eigen website',
  other: 'Overig',
};

function visitorsOfSource(sources: { source: string; visitors: number }[], key: string) {
  return sources.find((row) => row.source === key)?.visitors ?? 0;
}

/** All six sources, most visitors first (ties keep the fixed order); a source without visitors shows 0. */
export function toSourceRows(sources: { source: string; visitors: number }[]): HajjShareRow[] {
  const total = sources.reduce((sum, row) => sum + row.visitors, 0);
  const rows = SOURCE_KEYS.map((key) => {
    const visitors = visitorsOfSource(sources, key);
    return { key, label: SOURCE_LABELS[key], visitors, percent: percentOf(visitors, total) };
  });
  return rows.sort((first, second) => second.visitors - first.visitors);
}
