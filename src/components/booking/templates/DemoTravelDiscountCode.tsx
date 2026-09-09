'use client';

import { DT_BUTTON_CLASS, DT_COLORS } from './DemoTravelTheme';

import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

function DiscountFeedback({ discount }: { discount: DiscountValidationState }) {
  if (discount.discountError) {
    return <p className="mt-2 text-[16px] text-red-500">{discount.discountError}</p>;
  }
  if (discount.discountMessage) {
    return (
      <p className="mt-2 text-[16px]" style={{ color: DT_COLORS.goldDark }}>
        {discount.discountMessage}
      </p>
    );
  }
  return null;
}

// Card #213: the discount code lives on the pilgrim-details step, not on the
// selection step. Input follows the global input token (creamPale, 20px
// radius, gold border on focus) and the apply button is the gold button.
export default function DemoTravelDiscountCode({
  discount,
}: {
  discount: DiscountValidationState;
}) {
  return (
    <section>
      <label
        htmlFor="demo-travel-discount-code"
        className="block text-[24px] leading-[1.1] font-bold"
        style={{ color: DT_COLORS.dark }}
      >
        Kortingscode
      </label>
      <p className="mt-2 text-[16px]" style={{ color: DT_COLORS.muted }}>
        Heb je een kortingscode? Vul deze hier in.
      </p>
      <div className="mt-4 flex gap-3">
        <input
          id="demo-travel-discount-code"
          type="text"
          value={discount.discountCode}
          onChange={(event) => discount.setDiscountCode(event.target.value)}
          placeholder="Kortingscode"
          className="w-full rounded-[20px] border border-transparent px-5 py-[15px] text-[18px] outline-none focus:border-[#D2B252]"
          style={{ backgroundColor: DT_COLORS.creamPale, color: DT_COLORS.dark }}
        />
        <button
          type="button"
          onClick={() => discount.handleApplyDiscount()}
          disabled={discount.isValidating}
          className={`shrink-0 ${DT_BUTTON_CLASS} disabled:opacity-50 disabled:hover:translate-y-0`}
          style={{ backgroundColor: DT_COLORS.gold }}
        >
          {discount.isValidating ? 'Bezig...' : 'Toepassen'}
        </button>
      </div>
      <DiscountFeedback discount={discount} />
    </section>
  );
}
