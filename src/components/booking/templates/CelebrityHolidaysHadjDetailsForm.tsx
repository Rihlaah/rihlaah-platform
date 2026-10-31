'use client';

import {
  CHH_CHECKOUT_CARD_CLASS,
  CHH_CHECKOUT_CARD_SHADOW,
  CHH_COLORS,
} from './CelebrityHolidaysHadjTheme';
import { InfoCircleIcon } from './CelebrityHolidaysHadjUi';

import { BookingFormFields } from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';

type DetailsFormState = React.ComponentProps<typeof BookingFormFields>;

// Reference form labels (card #235) are medium weight, not bold: 18px / 500
// in rgb(37,33,34) on desktop, 16px below the 768px mobile breakpoint. The
// shared fields are restyled from the outside so the default checkout keeps
// its own look; the 27px line box keeps the label level with the input text.
const LABEL_OVERRIDE_CLASS =
  '[&_label]:text-[16px] [&_label]:leading-[27px] [&_label]:font-medium [&_label]:text-[#252122] [&_label_span]:text-[#252122] md:[&_label]:text-[18px]';

// Reference notice above the form (card #224): a cream block with rounded
// top corners only, sitting flush on the white card below it. 36px circled
// "i" icon, 30px from the copy; the second sentence is a 20px black <b>.
// Mobile (card #236): 40px 24px 50px padding, a 24px icon flush with the
// first line 20px from the copy, and 18px / lh 24 for both sentences.
function DetailsNotice() {
  return (
    <div
      className="flex items-start gap-5 rounded-t-[19px] px-6 pt-10 pb-[50px] md:gap-[30px] md:px-[35px] md:pt-[60px] md:pb-[70px]"
      style={{ backgroundColor: CHH_COLORS.cream }}
    >
      <InfoCircleIcon className="h-6 w-6 md:mt-[22px] md:h-9 md:w-9" />
      <p
        className="text-[18px] leading-[24px] md:leading-[27px]"
        style={{ color: CHH_COLORS.muted }}
      >
        Vul de onderstaande velden met je persoonlijke gegevens en die van je medereiziger(s).{' '}
        <b className="text-[18px] font-bold text-black md:text-[20px]">
          De informatie moet overeenkomen met de informatie van je paspoort!
        </b>
      </p>
    </div>
  );
}

// "Gegevens Hoofdboeker" card (card #223): the reference checkout card with
// the 40px / 700 heading (23px on mobile, card #234); the fields themselves
// are the shared booking form on the reference's cream input background.
export default function CelebrityHolidaysHadjDetailsForm({
  formState,
}: {
  formState: DetailsFormState;
}) {
  return (
    <div>
      <DetailsNotice />
      <section className={CHH_CHECKOUT_CARD_CLASS} style={{ boxShadow: CHH_CHECKOUT_CARD_SHADOW }}>
        <h2
          className="mb-[26px] text-[23px] leading-[1.1] font-bold tracking-[-0.36px] md:text-[32px] lg:text-[40px]"
          style={{ color: CHH_COLORS.dark }}
        >
          Gegevens Hoofdboeker
        </h2>
        <div className={LABEL_OVERRIDE_CLASS}>
          <BookingFormFields {...formState} headerBackgroundColor={CHH_COLORS.cream} />
        </div>
      </section>
    </div>
  );
}
