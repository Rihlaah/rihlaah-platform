import { describe, expect, it } from 'vitest';

import {
  type AmendmentSnapshot,
  diffAmendmentSnapshots,
} from '@/lib/services/booking/amendment/amendment-snapshot-diff';
import {
  type AmendmentMoneyBlock,
  BookingAmendmentEmail,
  bookingAmendmentSubject,
} from '@/emails/BookingAmendmentEmail';

import {
  ARABIC_INDIC_DIGITS,
  languageFor,
  leftToRightValues,
  renderMail,
  TEST_BRANDING,
  visibleText,
} from './golden/mail-test-helpers';

// Card #703: the amendment mail and its Was -> Is nu table in English and
// Arabic. Dutch is pinned by dutch-golden.test.ts and amendment-snapshot-diff.test.ts.

const before: AmendmentSnapshot = {
  booking: {
    trip_id: 't1',
    trip_name: 'Umrah Ramadan',
    trip_start_date: '2027-01-05',
    trip_end_date: '2027-01-19',
    total_amount: 3150,
    discount_amount: 0,
    amendment_fees_amount: 0,
  },
  pilgrims: [
    {
      booking_pilgrim_id: 'p1',
      first_name: 'Ahmed',
      last_name: 'Al-Hassan',
      preferred_roomtype: 'Quad',
    },
  ],
};
const after: AmendmentSnapshot = {
  booking: {
    trip_id: 't2',
    trip_name: 'Umrah Sjawwal',
    trip_start_date: '2027-02-02',
    trip_end_date: '2027-02-16',
    total_amount: 5240.5,
    discount_amount: 10,
    discount_code: 'ZOMER',
    amendment_fees_amount: 25,
  },
  pilgrims: [
    {
      booking_pilgrim_id: 'p1',
      first_name: 'Ahmed',
      last_name: 'Al-Hassan',
      preferred_roomtype: 'Double',
    },
    {
      booking_pilgrim_id: 'p2',
      first_name: 'Fatima',
      last_name: 'Al-Hassan',
      preferred_roomtype: 'Double',
    },
    { booking_pilgrim_id: 'p3', first_name: null, last_name: null, preferred_roomtype: 'Double' },
  ],
};

async function renderIn(
  locale: 'en' | 'ar',
  money: AmendmentMoneyBlock | null,
  names: string[] = ['Fatima Al-Hassan'],
) {
  const language = await languageFor(locale);
  const html = await renderMail(
    <BookingAmendmentEmail
      customerName="Ahmed Al-Hassan"
      bookingNumber="RIH-2026-0042"
      diff={diffAmendmentSnapshots(before, after, language)}
      money={money}
      completion={{ names, url: 'https://app.rihlaah.test/complete?token=t' }}
      branding={TEST_BRANDING}
      language={language}
    />,
  );
  return { html, text: visibleText(html), language };
}

describe('diffAmendmentSnapshots in another language', () => {
  it('writes the fixed words of the rows in English', async () => {
    const language = await languageFor('en');
    const diff = diffAmendmentSnapshots(before, after, language);

    expect(diff.tripChange).toEqual({
      from: 'Umrah Ramadan (5 January 2027 - 19 January 2027)',
      to: 'Umrah Sjawwal (2 February 2027 - 16 February 2027)',
    });
    expect(diff.rows.map((row) => row.label)).toEqual([
      'Person added',
      'Person added',
      'Room Ahmed Al-Hassan',
      'Room Fatima Al-Hassan',
      'Room Unknown',
      'Discount',
      'Amendment fee',
    ]);
    expect(diff.rows[1].now).toBe('Unknown');
    expect(diff.rows[5].now).toBe('-€10.00 (ZOMER)');
  });

  it('writes the fixed words of the rows in Arabic with Western digits', async () => {
    const language = await languageFor('ar');
    const diff = diffAmendmentSnapshots(before, after, language);

    expect(diff.rows[0].label).toBe('تمت إضافة شخص');
    expect(diff.rows[1].now).toBe('غير معروف');
    expect(diff.rows[2].label).toBe('غرفة Ahmed Al-Hassan');
    expect(JSON.stringify(diff)).not.toMatch(ARABIC_INDIC_DIGITS);
  });
});

describe('BookingAmendmentEmail in English', () => {
  it('writes the mail, the money sentence and the completion block', async () => {
    const money = {
      kind: 'pay',
      paid: 3150,
      open: 2090.5,
      paymentUrl: 'https://pay.test/x',
    } as const;
    const { text, language } = await renderIn('en', money);

    expect(bookingAmendmentSubject('RIH-2026-0042', language)).toBe(
      'Your booking RIH-2026-0042 has been changed',
    );
    expect(text).toContain('Your trip has changed:');
    expect(text).toContain('Dear Ahmed Al-Hassan,');
    expect(text).toContain('Already paid: €3,150.00. Still to pay: €2,090.50');
    expect(text).toContain('Pay now');
    expect(text).toContain('we still need details from Fatima Al-Hassan');
  });

  it.each([
    [
      { kind: 'refund', amount: 120.25, online: 120.25 } as const,
      'You will receive €120.25 back from us. This amount has been requested from the payment provider',
    ],
    [{ kind: 'credit', amount: 75 } as const, 'You have a credit of €75.00'],
  ])('writes the %j sentence', async (money, expected) => {
    const { text } = await renderIn('en', money);

    expect(text).toContain(expected);
  });

  it('names the new travellers when no name is known', async () => {
    const { text } = await renderIn('en', null, []);

    expect(text).toContain('we still need details from the new travellers');
  });
});

describe('BookingAmendmentEmail in Arabic', () => {
  it('is right-to-left, mirrors the trip arrow and isolates the values', async () => {
    const { html, text, language } = await renderIn('ar', {
      kind: 'pay',
      paid: 3150,
      open: 2090.5,
      paymentUrl: null,
    });

    expect(bookingAmendmentSubject('RIH-2026-0042', language)).toBe('تم تعديل حجزك RIH-2026-0042');
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(text).toContain('تم تغيير رحلتك:');
    expect(text).toContain('←');
    expect(text).not.toContain('→');
    expect(text).not.toMatch(ARABIC_INDIC_DIGITS);
    const isolated = leftToRightValues(html);
    expect(isolated).toContain('RIH-2026-0042');
    expect(isolated.some((value) => value.includes('3,150.00'))).toBe(true);
  });
});
