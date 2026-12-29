import { describe, expect, it } from 'vitest';

import { journeyDurationMinutes } from '@/lib/utils/flight-journey';

const AMSTERDAM = 'Europe/Amsterdam';
const RIYADH = 'Asia/Riyadh';
const ISTANBUL = 'Europe/Istanbul';

const AMSTERDAM_TO_RIYADH_MINUTES = 375; // 6 u 15 min
const RIYADH_TO_AMSTERDAM_MINUTES = 445; // 7 u 25 min
const VIA_ISTANBUL_MINUTES = 425; // 7 u 05 min including the stop

const DIRECT = {
  departure_date: '2026-12-05',
  departure_time: '10:25:00',
  departure_time_zone: AMSTERDAM,
  arrival_time: '18:40:00',
  arrival_time_zone: RIYADH,
};

describe('journeyDurationMinutes (card #681, bug 5)', () => {
  it('uses the zones of both airports instead of subtracting wall times', () => {
    expect(journeyDurationMinutes([DIRECT])).toBe(AMSTERDAM_TO_RIYADH_MINUTES);
  });

  it('measures a flight that crosses midnight', () => {
    expect(
      journeyDurationMinutes([
        {
          departure_date: '2026-12-19',
          departure_time: '23:30',
          departure_time_zone: RIYADH,
          arrival_time: '04:55',
          arrival_time_zone: AMSTERDAM,
        },
      ]),
    ).toBe(RIYADH_TO_AMSTERDAM_MINUTES);
  });

  it('spans a connection from the first departure to the last arrival', () => {
    const first = {
      ...DIRECT,
      arrival_time: '15:45:00',
      arrival_time_zone: ISTANBUL,
    };
    const second = {
      departure_date: '2026-12-05',
      departure_time: '17:00:00',
      departure_time_zone: ISTANBUL,
      arrival_time: '19:30:00',
      arrival_time_zone: RIYADH,
    };
    expect(journeyDurationMinutes([first, second])).toBe(VIA_ISTANBUL_MINUTES);
  });

  it('is null when a zone is unknown', () => {
    expect(journeyDurationMinutes([{ ...DIRECT, arrival_time_zone: null }])).toBeNull();
    expect(journeyDurationMinutes([{ ...DIRECT, departure_time_zone: undefined }])).toBeNull();
  });

  it('is null when the departure date or a time is missing', () => {
    expect(journeyDurationMinutes([{ ...DIRECT, departure_date: null }])).toBeNull();
    expect(journeyDurationMinutes([{ ...DIRECT, arrival_time: '' }])).toBeNull();
  });

  it('is null when a connection leaves before the previous leg has landed', () => {
    const second = { ...DIRECT, departure_time: '10:30:00', departure_time_zone: RIYADH };
    expect(journeyDurationMinutes([DIRECT, second])).toBeNull();
  });

  it('is null without legs', () => {
    expect(journeyDurationMinutes([])).toBeNull();
  });
});
