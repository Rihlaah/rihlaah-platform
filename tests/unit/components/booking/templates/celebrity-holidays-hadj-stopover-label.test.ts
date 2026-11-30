import { describe, expect, it } from 'vitest';

import {
  stopoverLabel,
  type TemplateFlightItem,
} from '@/components/booking/templates/CelebrityHolidaysHadjDeparture';

const finalLeg: TemplateFlightItem = { arrival_airport: 'Medina - Prince Mohammad Bin Abdulaziz' };

describe('stopoverLabel (card #601)', () => {
  it('shows Nonstop for a direct flight', () => {
    expect(stopoverLabel([finalLeg])).toBe('(Nonstop)');
  });

  it('shows only the stopover city, not the full airport name', () => {
    const stop: TemplateFlightItem = {
      arrival_airport: 'Jeddah - King Abdulaziz International Airport',
      arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
    };
    expect(stopoverLabel([stop, finalLeg])).toBe('(Via Jeddah)');
  });

  it('lists every stopover city', () => {
    const jeddah: TemplateFlightItem = {
      arrival_airport_ref: { city: 'Jeddah', iata_code: 'JED' },
    };
    const riyadh: TemplateFlightItem = {
      arrival_airport_ref: { city: 'Riyadh', iata_code: 'RUH' },
    };
    expect(stopoverLabel([jeddah, riyadh, finalLeg])).toBe('(Via Jeddah, Riyadh)');
  });

  it('falls back to the IATA code when the city is missing', () => {
    const stop: TemplateFlightItem = { arrival_airport_ref: { city: null, iata_code: 'JED' } };
    expect(stopoverLabel([stop, finalLeg])).toBe('(Via JED)');
  });

  it('falls back to the short legacy text when no airport row is linked', () => {
    const stop: TemplateFlightItem = {
      arrival_airport: 'Jeddah - King Abdulaziz International Airport',
      arrival_airport_ref: null,
    };
    expect(stopoverLabel([stop, finalLeg])).toBe('(Via Jeddah)');
  });

  it('never shows an empty Via', () => {
    expect(stopoverLabel([{}, finalLeg])).toBe('(Met overstap)');
  });
});
