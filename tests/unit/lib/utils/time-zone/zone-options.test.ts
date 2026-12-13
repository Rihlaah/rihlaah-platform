import { afterEach, describe, expect, it } from 'vitest';

import {
  buildTimeZoneOptions,
  CURATED_TIME_ZONES,
  filterTimeZoneOptions,
  zonePlaceName,
} from '@/lib/utils/time-zone/zone-options';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];
const DECEMBER = new Date('2026-12-14T12:00:00Z');
const JULY = new Date('2026-07-01T12:00:00Z');
const CURATED_ZONE_COUNT = 28;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

function labelOf(options: ReturnType<typeof buildTimeZoneOptions>, zone: string): string {
  return options.find((option) => option.value === zone)?.label ?? '';
}

describe('curated zones', () => {
  it('keeps the contract list verbatim, in order', () => {
    expect(CURATED_TIME_ZONES).toHaveLength(CURATED_ZONE_COUNT);
    expect(CURATED_TIME_ZONES[0]).toEqual({ zone: 'Europe/Amsterdam', place: 'Nederland' });
    expect(CURATED_TIME_ZONES[1]).toEqual({ zone: 'Asia/Riyadh', place: 'Saudi-Arabië' });
    expect(CURATED_TIME_ZONES.at(-1)).toEqual({
      zone: 'America/New_York',
      place: 'Verenigde Staten (oost)',
    });
  });
});

describe('zonePlaceName', () => {
  it('uses the Dutch name of a curated zone and the city of any other zone', () => {
    expect(zonePlaceName('Asia/Riyadh')).toBe('Saudi-Arabië');
    expect(zonePlaceName('America/Sao_Paulo')).toBe('Sao Paulo');
    expect(zonePlaceName('UTC')).toBe('UTC');
  });

  it('adds the region to a zone with three parts, so the city is not bare', () => {
    expect(zonePlaceName('America/North_Dakota/Center')).toBe('Center, North Dakota');
    expect(zonePlaceName('America/Indiana/Knox')).toBe('Knox, Indiana');
    expect(zonePlaceName('America/Kentucky/Monticello')).toBe('Monticello, Kentucky');
    expect(zonePlaceName('America/Argentina/Buenos_Aires')).toBe('Buenos Aires, Argentina');
  });
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('labels every option GMT+X (Plaats) for the date of the form', () => {
    process.env.TZ = processZone;
    const winter = buildTimeZoneOptions({ deviceZone: 'Europe/Amsterdam', instant: DECEMBER });
    const summer = buildTimeZoneOptions({ deviceZone: 'Europe/Amsterdam', instant: JULY });
    expect(labelOf(winter, 'Asia/Riyadh')).toBe('GMT+3 (Saudi-Arabië)');
    expect(labelOf(winter, 'America/Sao_Paulo')).toBe('GMT-3 (Sao Paulo)');
    expect(labelOf(winter, 'Asia/Kolkata')).toBe('GMT+5:30 (India)');
    expect(labelOf(summer, 'Europe/Brussels')).toBe('GMT+2 (België)');
  });

  it('lists the curated zones first, then every other zone the runtime knows', () => {
    process.env.TZ = processZone;
    const options = buildTimeZoneOptions({ deviceZone: 'Europe/Amsterdam', instant: DECEMBER });
    const curated = CURATED_TIME_ZONES.map((entry) => entry.zone);
    expect(options.slice(0, curated.length).map((option) => option.value)).toEqual(curated);
    expect(options.some((option) => option.value === 'Pacific/Auckland')).toBe(true);
    const values = options.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('the device zone', () => {
  it('carries " · lokale tijd" and keeps its curated place', () => {
    const options = buildTimeZoneOptions({ deviceZone: 'Asia/Riyadh', instant: DECEMBER });
    expect(labelOf(options, 'Asia/Riyadh')).toBe('GMT+3 (Saudi-Arabië) · lokale tijd');
    expect(options[1].value).toBe('Asia/Riyadh');
    expect(options.filter((option) => option.isDevice)).toHaveLength(1);
  });

  it('is shown first when it is not in the curated list', () => {
    const options = buildTimeZoneOptions({ deviceZone: 'Asia/Tokyo', instant: DECEMBER });
    expect(options[0].value).toBe('Asia/Tokyo');
    expect(options[0].label).toBe('GMT+9 (Tokyo) · lokale tijd');
    expect(options[1].value).toBe('Europe/Amsterdam');
  });

  it('is not offered when the server would refuse it (Etc/GMT zones)', () => {
    const options = buildTimeZoneOptions({ deviceZone: 'Etc/GMT+3', instant: DECEMBER });
    expect(options.some((option) => option.value === 'Etc/GMT+3')).toBe(false);
    expect(options[0].value).toBe('Europe/Amsterdam');
  });

  it('is absent when the device zone is unknown', () => {
    const options = buildTimeZoneOptions({ deviceZone: null, instant: DECEMBER });
    expect(options.some((option) => option.isDevice)).toBe(false);
    expect(options[0].value).toBe('Europe/Amsterdam');
  });
});

describe('zones that must stay selectable', () => {
  it('adds a stored zone the runtime list does not contain', () => {
    const options = buildTimeZoneOptions({
      deviceZone: 'Europe/Amsterdam',
      instant: DECEMBER,
      includeZones: ['Etc/GMT-3'],
    });
    expect(options.some((option) => option.value === 'Etc/GMT-3')).toBe(true);
  });

  it('does not list the Calcutta alias next to Kolkata', () => {
    const options = buildTimeZoneOptions({ deviceZone: null, instant: DECEMBER });
    expect(options.some((option) => option.value === 'Asia/Calcutta')).toBe(false);
  });
});

describe('filterTimeZoneOptions', () => {
  const options = buildTimeZoneOptions({ deviceZone: 'Europe/Amsterdam', instant: DECEMBER });
  const valuesFor = (query: string) =>
    filterTimeZoneOptions(options, query).map((option) => option.value);

  it('returns everything for an empty query', () => {
    expect(valuesFor('  ')).toHaveLength(options.length);
  });

  it('finds a zone by Dutch place name, city and zone id, ignoring case and accents', () => {
    expect(valuesFor('saudi')).toContain('Asia/Riyadh');
    expect(valuesFor('RIYADH')).toContain('Asia/Riyadh');
    expect(valuesFor('oostenrijk')).toContain('Europe/Vienna');
    expect(valuesFor('sao paulo')).toContain('America/Sao_Paulo');
  });

  it('finds the Saudi zone by the cities of the pilgrimage', () => {
    for (const query of ['Mekka', 'makkah', 'Mecca', 'Medina', 'Madinah', 'Jeddah']) {
      expect(valuesFor(query)).toContain('Asia/Riyadh');
    }
  });

  it('finds a three-part zone by its city and by its region', () => {
    expect(valuesFor('center')).toContain('America/North_Dakota/Center');
    expect(valuesFor('north dakota')).toContain('America/North_Dakota/Center');
    expect(valuesFor('knox')).toContain('America/Indiana/Knox');
    expect(valuesFor('indiana')).toContain('America/Indiana/Knox');
  });

  it('finds zones by offset, as "GMT+3", "gmt +3" or "+3"', () => {
    for (const query of ['GMT+3', 'gmt +3', '+3']) {
      const found = valuesFor(query);
      expect(found).toContain('Asia/Riyadh');
      expect(found).not.toContain('Europe/Amsterdam');
      expect(found).not.toContain('Asia/Tehran');
    }
  });

  it('finds half-hour zones by offset', () => {
    expect(valuesFor('+5:30')).toContain('Asia/Kolkata');
    expect(valuesFor('GMT+5:30')).not.toContain('Asia/Riyadh');
  });

  it('finds negative offsets', () => {
    expect(valuesFor('-5')).toContain('America/New_York');
  });
});
