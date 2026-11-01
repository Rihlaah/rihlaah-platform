'use client';

import { CHH_CHECKOUT_CARD_SHADOW, CHH_COLORS } from './CelebrityHolidaysHadjTheme';

import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

function DiscountFeedback({ discount }: { discount: DiscountValidationState }) {
  if (discount.discountError) {
    return <p className="mt-2 text-[16px] text-red-500">{discount.discountError}</p>;
  }
  if (discount.discountMessage) {
    return (
      <p className="mt-2 text-[16px]" style={{ color: CHH_COLORS.goldDark }}>
        {discount.discountMessage}
      </p>
    );
  }
  return null;
}

// Discount-code card of the reference checkout (cards #213 / #226): a
// 10 / 40 / 30 / 55 padded card, the 18px / 500 prompt, a 255x42 cream
// "Waardeboncode" field and the 40px gold pill button right against it.
export default function CelebrityHolidaysHadjDiscountCode({
  discount,
}: {
  discount: DiscountValidationState;
}) {
  return (
    <section
      className="rounded-[10px] bg-white pt-[10px] pr-10 pb-[30px] pl-[55px]"
      style={{ boxShadow: CHH_CHECKOUT_CARD_SHADOW }}
    >
      <div className="mt-6">
        <label
          htmlFor="celebrity-holidays-hadj-discount-code"
          className="block h-9 text-[18px] leading-[18px] font-medium tracking-[-0.36px]"
          style={{ color: CHH_COLORS.dark }}
        >
          Vul hieronder je kortingscode in.
        </label>
        <div className="mt-[3px] ml-[10px] flex flex-wrap items-start gap-y-2">
          <input
            id="celebrity-holidays-hadj-discount-code"
            type="text"
            value={discount.discountCode}
            onChange={(event) => discount.setDiscountCode(event.target.value)}
            placeholder="Waardeboncode"
            className="h-[42px] w-[255px] max-w-full rounded-[19px] border border-transparent px-6 py-3 text-[16px] outline-none placeholder:text-[#6A6965] focus:border-[#D2B252]"
            style={{ backgroundColor: CHH_COLORS.cream, color: CHH_COLORS.dark }}
          />
          <button
            type="button"
            onClick={() => discount.handleApplyDiscount()}
            disabled={discount.isValidating}
            className="h-10 shrink-0 rounded-[30px] px-[30px] text-[16px] leading-4 font-medium tracking-[0.16px] transition-transform duration-200 hover:-translate-y-0.5 disabled:opacity-50 disabled:hover:translate-y-0"
            style={{ backgroundColor: CHH_COLORS.gold, color: CHH_COLORS.creamPale }}
          >
            {discount.isValidating ? 'Bezig...' : 'Toepassen'}
          </button>
        </div>
        <DiscountFeedback discount={discount} />
      </div>
    </section>
  );
}
