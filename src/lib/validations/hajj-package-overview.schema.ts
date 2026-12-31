import { z } from 'zod';

import { parseAmount } from '@/lib/utils/amount-input';

import type { Translate } from '@/lib/i18n/translate';

// What the organiser's editor saves about one package: its period, hotel stays and flight options
// (all prices in SAR). One schema for the form and for the API route; the messages come from the
// translator (`hajjSeasons.packages.overview.validation`).

export const OVERVIEW_MAX_STAYS = 6;
export const OVERVIEW_MAX_FLIGHTS = 4;
export const OVERVIEW_MAX_DAY_OFFSET = 2;
export const OVERVIEW_NOTE_MAX_LENGTH = 200;
const MAX_AMOUNT = 9_999_999_999.99;

/** An empty input means "not filled in". */
function blankToNull(value: unknown): unknown {
  const isBlank = value === undefined || (typeof value === 'string' && value.trim() === '');
  return isBlank ? null : value;
}

function toAmount(value: unknown): unknown {
  const filled = blankToNull(value);
  return typeof filled === 'string' ? parseAmount(filled) : filled;
}

const amount = (message: string) =>
  z.preprocess(toAmount, z.number({ message }).min(0, message).max(MAX_AMOUNT, message).nullable());

const date = (message: string) => z.preprocess(blankToNull, z.iso.date({ message }).nullable());

const clockTime = (message: string) =>
  z.preprocess(blankToNull, z.iso.time({ precision: -1, message }).nullable());

const chosen = (message: string) => z.guid({ message });

const chosenOrNone = (message: string) => z.preprocess(blankToNull, z.guid({ message }).nullable());

/** Both ends filled in and the end first: the message goes to the end. */
function refuseEndBeforeStart(
  range: { start: string | null; end: string | null; path: string; message: string },
  context: z.RefinementCtx,
): void {
  if (range.start && range.end && range.end < range.start) {
    context.addIssue({ code: 'custom', path: [range.path], message: range.message });
  }
}

function staySchema(translate: Translate) {
  return z
    .strictObject({
      accommodationId: chosen(translate('hotel')),
      checkInDate: date(translate('date')),
      checkOutDate: date(translate('date')),
    })
    .superRefine((stay, context) => {
      const { checkInDate: start, checkOutDate: end } = stay;
      const message = translate('dateOrder');
      refuseEndBeforeStart({ start, end, path: 'checkOutDate', message }, context);
    });
}

function legSchema(translate: Translate) {
  const dayOffset = translate('dayOffset');
  return z.strictObject({
    departureAirportId: chosenOrNone(translate('airport')),
    arrivalAirportId: chosenOrNone(translate('airport')),
    departureTime: clockTime(translate('time')),
    arrivalTime: clockTime(translate('time')),
    arrivalDayOffset: z.coerce
      .number({ message: dayOffset })
      .int(dayOffset)
      .min(0, dayOffset)
      .max(OVERVIEW_MAX_DAY_OFFSET, dayOffset),
  });
}

function pricesSchema(translate: Translate) {
  const price = amount(translate('amount'));
  return z.strictObject({
    '1-persoons': price,
    '2-persoons': price,
    '3-persoons': price,
    '4-persoons': price,
  });
}

function flightSchema(translate: Translate) {
  const note = translate('note');
  return z.strictObject({
    airlineId: chosen(translate('airline')),
    flightPrice: amount(translate('amount')),
    note: z.preprocess(
      blankToNull,
      z.string({ message: note }).trim().max(OVERVIEW_NOTE_MAX_LENGTH, note).nullable(),
    ),
    outbound: legSchema(translate),
    return: legSchema(translate),
    prices: pricesSchema(translate),
  });
}

export function createHajjPackageOverviewSchema(translate: Translate) {
  return z
    .strictObject({
      startDate: date(translate('date')),
      endDate: date(translate('date')),
      stays: z.array(staySchema(translate)).max(OVERVIEW_MAX_STAYS, translate('tooManyStays')),
      flights: z
        .array(flightSchema(translate))
        .max(OVERVIEW_MAX_FLIGHTS, translate('tooManyFlights')),
    })
    .superRefine((overview, context) => {
      const { startDate: start, endDate: end } = overview;
      const message = translate('dateOrder');
      refuseEndBeforeStart({ start, end, path: 'endDate', message }, context);
    });
}

export type HajjPackageOverviewInput = z.output<ReturnType<typeof createHajjPackageOverviewSchema>>;
