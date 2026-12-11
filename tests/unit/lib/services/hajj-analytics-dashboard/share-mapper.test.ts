import { describe, expect, it } from 'vitest';

import { toDeviceRows, toSourceRows } from '@/lib/services/hajj-analytics-dashboard/share-mapper';

import { fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Herkomst" and "Apparaten".

describe('toDeviceRows', () => {
  it('shows Desktop, Mobiel and Tablet in that order', () => {
    expect(toDeviceRows(fixtureSummary.devices).map((row) => row.label)).toEqual([
      'Desktop',
      'Mobiel',
      'Tablet',
    ]);
  });

  it('shows a device without visitors as 0 and keeps the shares of the others', () => {
    const rows = toDeviceRows([{ device_type: 'mobile', visitors: 4 }]);

    expect(rows).toEqual([
      { key: 'desktop', label: 'Desktop', visitors: 0, percent: 0 },
      { key: 'mobile', label: 'Mobiel', visitors: 4, percent: 100 },
      { key: 'tablet', label: 'Tablet', visitors: 0, percent: 0 },
    ]);
  });

  it('shows three empty rows without any visitor', () => {
    expect(toDeviceRows([]).map((row) => row.visitors)).toEqual([0, 0, 0]);
  });
});

describe('toSourceRows', () => {
  it('shows every source, most visitors first, with its share of the visitors', () => {
    expect(toSourceRows(fixtureSummary.sources)).toEqual([
      { key: 'whatsapp', label: 'WhatsApp', visitors: 140, percent: 47 },
      { key: 'direct', label: 'Direct', visitors: 70, percent: 23 },
      { key: 'google', label: 'Google', visitors: 45, percent: 15 },
      { key: 'social', label: 'Social media', visitors: 25, percent: 8 },
      { key: 'website', label: 'Eigen website', visitors: 15, percent: 5 },
      { key: 'other', label: 'Overig', visitors: 5, percent: 2 },
    ]);
  });

  it('shows a source without visitors as 0, after the sources with visitors', () => {
    const rows = toSourceRows([{ source: 'website', visitors: 3 }]);

    expect(rows[0]).toEqual({ key: 'website', label: 'Eigen website', visitors: 3, percent: 100 });
    expect(rows.slice(1).map((row) => row.key)).toEqual([
      'direct',
      'whatsapp',
      'google',
      'social',
      'other',
    ]);
    expect(rows.slice(1).every((row) => row.visitors === 0 && row.percent === 0)).toBe(true);
  });

  it('shows six empty rows without any visitor', () => {
    expect(toSourceRows([]).map((row) => row.visitors)).toEqual([0, 0, 0, 0, 0, 0]);
  });
});
