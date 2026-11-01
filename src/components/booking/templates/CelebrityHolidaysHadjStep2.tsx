'use client';

import CelebrityHolidaysHadjConfirmBlock from './CelebrityHolidaysHadjConfirmBlock';
import CelebrityHolidaysHadjDetailsForm from './CelebrityHolidaysHadjDetailsForm';
import CelebrityHolidaysHadjDiscountCode from './CelebrityHolidaysHadjDiscountCode';
import CelebrityHolidaysHadjOrderPanel, {
  type CelebrityHolidaysHadjOrderPanelProps,
} from './CelebrityHolidaysHadjOrderPanel';
import CelebrityHolidaysHadjPayment, {
  type CelebrityHolidaysHadjPaymentProps,
} from './CelebrityHolidaysHadjPayment';
import { CHH_CHECKOUT_CONTAINER, CHH_COLORS } from './CelebrityHolidaysHadjTheme';

import type { BookingFormFields } from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';
import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

interface CelebrityHolidaysHadjStep2Props {
  formState: React.ComponentProps<typeof BookingFormFields>;
  order: CelebrityHolidaysHadjOrderPanelProps;
  discount: DiscountValidationState;
  payment: CelebrityHolidaysHadjPaymentProps;
  companyName: string;
  termsError?: string;
}

// The reference checkout page (card #223): no hero or tab bar, just the
// 40px / 500 page title (28px on mobile, card #234) and a 784 / 592
// two-column grid with 24px between the columns and 20px between the rows. The confirmation block is the
// grid's third child, so it sits under the left column below the taller
// right column, exactly where the reference puts it (card #227).
export default function CelebrityHolidaysHadjStep2(props: CelebrityHolidaysHadjStep2Props) {
  return (
    <main className={`${CHH_CHECKOUT_CONTAINER} pt-[60px] pb-[90px] md:pt-[100px]`}>
      <h1
        className="mb-[50px] text-[28px] leading-[1.1] font-medium tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Voer uw gegevens in
      </h1>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-[784fr_592fr]">
        <CelebrityHolidaysHadjDetailsForm formState={props.formState} />
        <div className="space-y-6">
          <CelebrityHolidaysHadjOrderPanel {...props.order} />
          <CelebrityHolidaysHadjDiscountCode discount={props.discount} />
          <CelebrityHolidaysHadjPayment {...props.payment} />
        </div>
        <CelebrityHolidaysHadjConfirmBlock
          companyName={props.companyName}
          error={props.termsError}
        />
      </div>
    </main>
  );
}
