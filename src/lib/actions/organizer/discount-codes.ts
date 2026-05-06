'use server';

import { getBookingsByDiscountCode as getBookings } from '@/lib/services/discount/discount-code-bookings';
import { deleteDiscountCode as deleteCode } from '@/lib/services/discount/discount-code-deleter';
import { getDiscountCodes as getCodes } from '@/lib/services/discount/discount-code-fetcher';
import { upsertDiscountCode as upsertCode } from '@/lib/services/discount/discount-code-upsert';

import type { DiscountCodeFormData } from '@/lib/types';

export async function getDiscountCodes(organizationId: string) {
  return getCodes(organizationId);
}

export async function upsertDiscountCode(
  data: DiscountCodeFormData,
  organizationId: string,
  codeId?: string,
) {
  return upsertCode({ data, organizationId, codeId });
}

export async function getBookingsByDiscountCode(discountCodeId: string, organizationId: string) {
  return getBookings(discountCodeId, organizationId);
}

export async function deleteDiscountCode(codeId: string, organizationId: string) {
  return deleteCode(codeId, organizationId);
}
