import { describe, expect, it } from 'vitest';

import { toDeviceRows } from '@/lib/services/hajj-analytics-dashboard/share-mapper';

import { fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Apparaten".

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
