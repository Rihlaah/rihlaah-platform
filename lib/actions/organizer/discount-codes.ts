'use server';

import {
  deleteDiscountCode as deleteCode,
  getBookingsByDiscountCode as getBookings,
  getDiscountCodes as getCodes,
  upsertDiscountCode as upsertCode,
} from '@/lib/actions/organizer/discount-codes';

import type { DiscountCodeFormData } from '@/lib/types';

export async function getDiscountCodes(organisatieId: string) {
  return getCodes(organisatieId);
}

export async function upsertDiscountCode(
  data: DiscountCodeFormData,
  organisatieId: string,
  codeId?: string,
) {
  return upsertCode(data, organisatieId, codeId);
}

export async function getBookingsByDiscountCode(discountCodeId: string, organisatieId: string) {
  return getBookings(discountCodeId, organisatieId);
}

export async function deleteDiscountCode(codeId: string, organisatieId: string) {
  return deleteCode(codeId, organisatieId);
}
