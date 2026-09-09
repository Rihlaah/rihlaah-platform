'use client';

import { ChevronLeft } from 'lucide-react';

import DemoTravelDiscountCode from './DemoTravelDiscountCode';
import { DT_COLORS } from './DemoTravelTheme';

import type { EventType } from '@/hooks/useBookingAnalytics';
import type { DiscountValidationState } from '@/hooks/useDiscountValidation';

import BookingFormSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingFormSection';
import PaymentSection, {
  type PaymentProviders,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

interface DemoTravelStep2Props {
  formState: React.ComponentProps<typeof BookingFormSection>;
  paymentProviders: PaymentProviders;
  paymentProvider: string;
  setPaymentProvider: (value: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (value: boolean) => void;
  isBooking: boolean;
  onBook: () => void;
  validationErrorTerms?: string;
  onBack: () => void;
  discount: DiscountValidationState;
  trackEvent: (event: EventType, data?: Record<string, unknown>) => Promise<void>;
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="mb-4 flex items-center gap-1 text-sm font-bold transition-opacity hover:opacity-60"
      style={{ color: DT_COLORS.dark }}
    >
      <ChevronLeft className="h-4 w-4" />
      Terug naar overzicht
    </button>
  );
}

export default function DemoTravelStep2(props: DemoTravelStep2Props) {
  return (
    <div>
      <BackButton onBack={props.onBack} />
      <BookingFormSection {...props.formState} />
      <div className="mt-8">
        <DemoTravelDiscountCode discount={props.discount} />
      </div>
      <div className="mt-8">
        <PaymentSection
          paymentProviders={props.paymentProviders}
          paymentProvider={props.paymentProvider}
          setPaymentProvider={props.setPaymentProvider}
          termsAccepted={props.termsAccepted}
          setTermsAccepted={props.setTermsAccepted}
          isBooking={props.isBooking}
          onBook={props.onBook}
          validationErrorTerms={props.validationErrorTerms}
          buttonColor={DT_COLORS.gold}
          trackEvent={props.trackEvent}
        />
      </div>
    </div>
  );
}
