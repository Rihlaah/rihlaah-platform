import { afterEach, describe, expect, it } from 'vitest';

import { formatGmtOffset, gmtLabel } from '@/lib/utils/time-zone/gmt-label';
import { getZoneOffsetMinutes, isValidTimeZone } from '@/lib/utils/time-zone/zone-offset';

const ORIGINAL_TZ = process.env.TZ;
const PROCESS_TIME_ZONES = ['Europe/Amsterdam', 'Asia/Riyadh', 'America/Los_Angeles'];

const DECEMBER_NOON = new Date('2026-12-14T12:00:00Z');
const JULY_NOON = new Date('2026-07-01T12:00:00Z');
const RIYADH_OFFSET = 180;
const AMSTERDAM_SUMMER_OFFSET = 120;
const NEW_YORK_WINTER_OFFSET = -300;
const NEPAL_OFFSET = 345;
const NEWFOUNDLAND_OFFSET = -210;
const NOT_A_ZONE = 42;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe.each(PROCESS_TIME_ZONES)('with the process time zone %s', (processZone) => {
  it('labels a zone by its GMT offset at the given instant', () => {
    process.env.TZ = processZone;
    expect(gmtLabel('Asia/Riyadh', DECEMBER_NOON)).toBe('GMT+3');
    expect(gmtLabel('Europe/Amsterdam', DECEMBER_NOON)).toBe('GMT+1');
    expect(gmtLabel('Europe/London', DECEMBER_NOON)).toBe('GMT+0');
    expect(gmtLabel('America/New_York', DECEMBER_NOON)).toBe('GMT-5');
  });

  it('is DST aware: Amsterdam is GMT+2 in July', () => {
    process.env.TZ = processZone;
    expect(gmtLabel('Europe/Amsterdam', JULY_NOON)).toBe('GMT+2');
    expect(gmtLabel('Europe/London', JULY_NOON)).toBe('GMT+1');
    expect(gmtLabel('America/New_York', JULY_NOON)).toBe('GMT-4');
    expect(gmtLabel('Asia/Riyadh', JULY_NOON)).toBe('GMT+3');
  });

  it('shows minutes only when they are not zero', () => {
    process.env.TZ = processZone;
    expect(gmtLabel('Asia/Kolkata', DECEMBER_NOON)).toBe('GMT+5:30');
    expect(gmtLabel('Asia/Kathmandu', DECEMBER_NOON)).toBe('GMT+5:45');
    expect(gmtLabel('America/St_Johns', DECEMBER_NOON)).toBe('GMT-3:30');
  });

  it('computes the offset in minutes of the event instant', () => {
    process.env.TZ = processZone;
    expect(getZoneOffsetMinutes('Asia/Riyadh', DECEMBER_NOON)).toBe(RIYADH_OFFSET);
    expect(getZoneOffsetMinutes('Europe/Amsterdam', JULY_NOON)).toBe(AMSTERDAM_SUMMER_OFFSET);
    expect(getZoneOffsetMinutes('UTC', DECEMBER_NOON)).toBe(0);
  });
});

describe('formatGmtOffset', () => {
  it('formats whole hours and half hours', () => {
    expect(formatGmtOffset(0)).toBe('GMT+0');
    expect(formatGmtOffset(RIYADH_OFFSET)).toBe('GMT+3');
    expect(formatGmtOffset(NEW_YORK_WINTER_OFFSET)).toBe('GMT-5');
    expect(formatGmtOffset(NEPAL_OFFSET)).toBe('GMT+5:45');
    expect(formatGmtOffset(NEWFOUNDLAND_OFFSET)).toBe('GMT-3:30');
  });
});

describe('isValidTimeZone', () => {
  it('accepts IANA names and refuses everything else', () => {
    expect(isValidTimeZone('Asia/Riyadh')).toBe(true);
    expect(isValidTimeZone('America/Argentina/Buenos_Aires')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('GMT+3')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone(null)).toBe(false);
    expect(isValidTimeZone(NOT_A_ZONE)).toBe(false);
  });
});
