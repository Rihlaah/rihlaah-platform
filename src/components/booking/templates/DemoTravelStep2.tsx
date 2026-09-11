'use client';

import DemoTravelConfirmBlock from './DemoTravelConfirmBlock';
import DemoTravelDetailsForm from './DemoTravelDetailsForm';
import DemoTravelDiscountCode from './DemoTravelDiscountCode';
import DemoTravelOrderPanel, { type DemoTravelOrderPanelProps } from './DemoTravelOrderPanel';
import DemoTravelPayment, { type DemoTravelPaymentProps } from './DemoTravelPayment';
import { DT_CHECKOUT_CONTAINER, DT_COLORS } from './DemoTravelTheme';

import type { BookingFormFields } from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';
import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

interface DemoTravelStep2Props {
  formState: React.ComponentProps<typeof BookingFormFields>;
  order: DemoTravelOrderPanelProps;
  discount: DiscountValidationState;
  payment: DemoTravelPaymentProps;
  companyName: string;
  termsError?: string;
}

// The reference checkout page (card #223): no hero or tab bar, just the
// 40px / 500 page title (28px on mobile, card #234) and a 784 / 592
// two-column grid with 24px between the columns and 20px between the rows. The confirmation block is the
// grid's third child, so it sits under the left column below the taller
// right column, exactly where the reference puts it (card #227).
export default function DemoTravelStep2(props: DemoTravelStep2Props) {
  return (
    <main className={`${DT_CHECKOUT_CONTAINER} pt-[60px] pb-[90px] md:pt-[100px]`}>
      <h1
        className="mb-[50px] text-[28px] leading-[1.1] font-medium tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
        style={{ color: DT_COLORS.dark }}
      >
        Voer uw gegevens in
      </h1>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-[784fr_592fr]">
        <DemoTravelDetailsForm formState={props.formState} />
        <div className="space-y-6">
          <DemoTravelOrderPanel {...props.order} />
          <DemoTravelDiscountCode discount={props.discount} />
          <DemoTravelPayment {...props.payment} />
        </div>
        <DemoTravelConfirmBlock companyName={props.companyName} error={props.termsError} />
      </div>
    </main>
  );
}
