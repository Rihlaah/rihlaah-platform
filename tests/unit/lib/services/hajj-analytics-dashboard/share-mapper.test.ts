import { describe, expect, it } from 'vitest';

import { toDeviceRows } from '@/lib/services/hajj-analytics-dashboard/share-mapper';

import { fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Apparaten".

describe('toDeviceRows', () => {
  it('translates the devices', () => {
    expect(toDeviceRows(fixtureSummary.devices).map((row) => row.label)).toEqual([
      'Mobiel',
      'Desktop',
      'Tablet',
    ]);
  });
});
