'use client';

import { DT_CHECKOUT_CARD_CLASS, DT_CHECKOUT_CARD_SHADOW, DT_COLORS } from './DemoTravelTheme';
import { InfoCircleIcon } from './DemoTravelUi';

import { BookingFormFields } from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';

type DetailsFormState = React.ComponentProps<typeof BookingFormFields>;

// Reference notice above the form (card #224): a cream block with rounded
// top corners only, sitting flush on the white card below it. 36px circled
// "i" icon, 30px from the copy; the second sentence is a 20px black <b>.
function DetailsNotice() {
  return (
    <div
      className="flex items-start gap-[30px] rounded-t-[19px] px-[35px] pt-[60px] pb-[70px]"
      style={{ backgroundColor: DT_COLORS.cream }}
    >
      <InfoCircleIcon className="mt-[22px] h-9 w-9" />
      <p className="text-[18px] leading-[27px]" style={{ color: DT_COLORS.muted }}>
        Vul de onderstaande velden met je persoonlijke gegevens en die van je medereiziger(s).{' '}
        <b className="text-[20px] font-bold text-black">
          De informatie moet overeenkomen met de informatie van je paspoort!
        </b>
      </p>
    </div>
  );
}

// "Gegevens Hoofdboeker" card (card #223): the reference checkout card with
// the 40px / 700 heading (23px on mobile, card #234); the fields themselves
// are the shared booking form on the reference's cream input background.
export default function DemoTravelDetailsForm({ formState }: { formState: DetailsFormState }) {
  return (
    <div>
      <DetailsNotice />
      <section className={DT_CHECKOUT_CARD_CLASS} style={{ boxShadow: DT_CHECKOUT_CARD_SHADOW }}>
        <h2
          className="mb-[26px] text-[23px] leading-[1.1] font-bold tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
          style={{ color: DT_COLORS.dark }}
        >
          Gegevens Hoofdboeker
        </h2>
        <BookingFormFields {...formState} headerBackgroundColor={DT_COLORS.cream} />
      </section>
    </div>
  );
}
