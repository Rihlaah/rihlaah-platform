import { z } from 'zod';

import type { Translate } from '@/lib/i18n/translate';

// Card #765: a Nusuk package of a Hajj season. One schema for the form and for the API routes; the
// messages come from the translator (`hajjSeasons.packages.validation`). Organisation, season and
// `details` are not input. Activating and deactivating is its own, smaller input.

export const HAJJ_ROOM_TYPES = ['1-persoons', '2-persoons', '3-persoons', '4-persoons'] as const;
export type HajjRoomType = (typeof HAJJ_ROOM_TYPES)[number];

const NAME_MAX_LENGTH = 100;
const NUSUK_PACKAGE_NAME_MAX_LENGTH = 200;
const CATEGORY_MAX_LENGTH = 100;
const SORT_ORDER_MAX = 9999;

function blankToNull(value: unknown): unknown {
  return typeof value === 'string' && value.trim() === '' ? null : value;
}

const optionalText = (maximum: number, message: string) =>
  z.preprocess(blankToNull, z.string({ message }).trim().max(maximum, message).nullable());

/** The chosen room types, each once and smallest first. */
const roomTypes = (message: string) =>
  z
    .array(z.enum(HAJJ_ROOM_TYPES, { message }), { message })
    .min(1, message)
    .transform((chosen) => HAJJ_ROOM_TYPES.filter((type) => chosen.includes(type)));

export function createHajjPackageInputSchema(translate: Translate) {
  const name = translate('name');
  const sortOrder = translate('sortOrder');
  return z.strictObject({
    name: z.string({ message: name }).trim().min(1, name).max(NAME_MAX_LENGTH, name),
    nusukPackageName: optionalText(NUSUK_PACKAGE_NAME_MAX_LENGTH, translate('nusukPackageName')),
    category: optionalText(CATEGORY_MAX_LENGTH, translate('category')),
    roomTypes: roomTypes(translate('roomTypes')),
    tripId: z.preprocess(blankToNull, z.guid({ message: translate('trip') }).nullable()),
    sortOrder: z.coerce
      .number({ message: sortOrder })
      .int(sortOrder)
      .min(0, sortOrder)
      .max(SORT_ORDER_MAX, sortOrder),
  });
}

export type HajjPackageInput = z.output<ReturnType<typeof createHajjPackageInputSchema>>;

export const hajjPackageStatusSchema = z.strictObject({ isActive: z.boolean() });
