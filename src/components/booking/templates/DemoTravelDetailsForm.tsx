'use client';

import { DT_CHECKOUT_CARD_CLASS, DT_CHECKOUT_CARD_SHADOW, DT_COLORS } from './DemoTravelTheme';

import { BookingFormFields } from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';

type DetailsFormState = React.ComponentProps<typeof BookingFormFields>;

// "Gegevens Hoofdboeker" card (card #223): the reference checkout card with
// the 40px / 700 heading; the fields themselves are the shared booking form
// on the reference's cream input background.
export default function DemoTravelDetailsForm({ formState }: { formState: DetailsFormState }) {
  return (
    <div>
      <section className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
        <h2
          className="mb-[26px] text-[32px] leading-[1.1] font-bold tracking-[-0.36px] lg:text-[40px]"
          style={{ color: DT_COLORS.dark }}
        >
          Gegevens Hoofdboeker
        </h2>
        <BookingFormFields {...formState} headerBackgroundColor={DT_COLORS.cream} />
      </section>
    </div>
  );
}
