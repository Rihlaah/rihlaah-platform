import { describe, expect, it } from 'vitest';

import { toDeviceRows, toSourceRows } from '@/lib/services/hajj-analytics-dashboard/share-mapper';

import { fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Herkomst" and "Apparaten".

describe('toSourceRows', () => {
  it('translates the sources and shows their share of the visitors', () => {
    const rows = toSourceRows(fixtureSummary.sources);

    expect(rows[0]).toEqual({ key: 'whatsapp', label: 'WhatsApp', visitors: 140, percent: 47 });
    expect(rows.map((row) => row.label)).toEqual([
      'WhatsApp',
      'Direct',
      'Google',
      'Social media',
      'Eigen website',
      'Overig',
    ]);
  });

  it('shows an unknown source as it is', () => {
    expect(toSourceRows([{ source: 'tv', visitors: 1 }])[0].label).toBe('tv');
  });

  it('is empty without visitors', () => {
    expect(toSourceRows([])).toEqual([]);
  });
});

describe('toDeviceRows', () => {
  it('translates the devices', () => {
    expect(toDeviceRows(fixtureSummary.devices).map((row) => row.label)).toEqual([
      'Mobiel',
      'Desktop',
      'Tablet',
    ]);
  });
});
