'use client';

// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { buildTripEventValues } from '@/lib/analytics/booking-event-values';
import { useBookingAnalytics } from '@/hooks/useBookingAnalytics';
import { type DiscountValidationState, useDiscountValidation } from '@/hooks/useDiscountValidation';

import DemoTravelsDetailsForm from './DemoTravelsDetailsForm';
import DemoTravelsInfoPanels from './DemoTravelsInfoPanels';
import DemoTravelsPayment from './DemoTravelsPayment';
import DemoTravelsSelectionSections from './DemoTravelsSelectionSections';
import DemoTravelsShell from './DemoTravelsShell';
import DemoTravelsSummary, { type DemoTravelsSummaryProps } from './DemoTravelsSummary';
import { DTS_BUTTON_STYLE, DTS_GHOST_BUTTON_CLASS } from './DemoTravelsTheme';
import DemoTravelsTripHeader from './DemoTravelsTripHeader';

import type { CustomCheckoutTemplateProps } from '@/components/booking/templates/TemplateRegistry';

import {
  type BookingPrices,
  calculateBookingPrices,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import {
  useBookingFormState,
  useBookingHandlers,
} from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

type BookingState = ReturnType<typeof useBookingFormState>;
type TrackEvent = ReturnType<typeof useBookingAnalytics>['trackEvent'];
type Handlers = ReturnType<typeof useBookingHandlers>;

interface CheckoutContext {
  props: CustomCheckoutTemplateProps;
  state: BookingState;
  handlers: Handlers;
  trackEvent: TrackEvent;
  prices: BookingPrices;
  discount: DiscountValidationState;
}

const NO_PERSONS_HINT = 'Selecteer eerst het aantal personen waarvoor u wilt boeken.';
const ROOMS_MISMATCH_HINT =
  'Aantal personen komt niet overeen met uw keuze. Pas eerst het aantal personen aan.';

function buildHandlerDeps(params: {
  props: CustomCheckoutTemplateProps;
  state: BookingState;
  trackEvent: TrackEvent;
  router: ReturnType<typeof useRouter>;
}): Parameters<typeof useBookingHandlers>[0] {
  const { props, state } = params;
  return {
    ...state,
    tripId: props.tripId,
    organizationId: props.organizationId,
    depositEnabled: props.depositEnabled,
    depositPercentage: props.depositPercentage,
    roomtypes: props.roomtypes,
    extras: props.extras,
    personTypes: props.personTypes,
    trackEvent: params.trackEvent,
    router: params.router,
    // Scopes the cash success redirect on the shared booking hosts.
    orgSlug: props.orgSlug,
  };
}

// The promo code is validated against the amount before it: the gross
// subtotal minus person-type discounts (same base as the other templates).
function useTemplateDiscount(
  props: CustomCheckoutTemplateProps,
  state: BookingState,
  prices: BookingPrices,
): DiscountValidationState {
  return useDiscountValidation({
    organizationId: props.organizationId,
    tripId: props.tripId,
    subTotal: prices.subTotal - prices.discount,
    paxCount: Object.values(state.travelers).reduce((sum, count) => sum + count, 0),
    discountCodeId: state.discountCodeId,
    setDiscountCodeId: state.setDiscountCodeId,
    setDiscountAmount: state.setDiscountAmount,
  });
}

// Browser Back on the details step returns to the selection step: a
// history entry is pushed when step 2 opens and popped back to step 1.
function useStepTwoHistory(state: BookingState) {
  const { bookingStep, setBookingStep } = state;
  useEffect(() => {
    if (bookingStep !== 2) {
      return undefined;
    }
    if (window.history.state?.demoTravelsStep !== 2) {
      window.history.pushState({ demoTravelsStep: 2 }, '');
    }
    function handlePopState() {
      setBookingStep(1);
      window.scrollTo({ top: 0 });
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [bookingStep, setBookingStep]);
}

function buildContinuation({ props, state, handlers, trackEvent }: CheckoutContext) {
  const roomPersons = handlers.getRoomPersonCount();
  const selectedSpots = handlers.getTotalSelectedSpots();
  const isIncomplete = roomPersons === 0 || selectedSpots !== handlers.getBookedPlaceCount();
  const mismatchHint = roomPersons === 0 ? NO_PERSONS_HINT : ROOMS_MISMATCH_HINT;
  return {
    canContinue: !props.isSoldOut && !isIncomplete,
    hint: !props.isSoldOut && isIncomplete ? mismatchHint : null,
    onContinue: () => {
      trackEvent('step_1_completed', {
        totalTravelers: roomPersons,
        totalSelectedSpots: selectedSpots,
      }).catch(() => {});
      state.setBookingStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  };
}

function buildSummaryProps(context: CheckoutContext): DemoTravelsSummaryProps {
  const { props, state, prices } = context;
  const discountTotal = prices.discount + state.discountAmount;
  return {
    trip: {
      tripName: props.trip.trip_name,
      startDate: props.trip.start_date,
      endDate: props.trip.end_date,
      durationDays: props.durationDays,
    },
    selection: { ...state, ...props },
    pricing: { subTotal: prices.subTotal, discountTotal, total: prices.subTotal - discountTotal },
    payment: { ...props, ...state },
    bookingStep: state.bookingStep,
    discount: props.isSoldOut ? null : context.discount,
    continuation: buildContinuation(context),
    trackEvent: context.trackEvent,
  };
}

function StepOneColumn({ props, state, handlers, trackEvent }: CheckoutContext) {
  return (
    <>
      <DemoTravelsSelectionSections {...props} {...state} {...handlers} trackEvent={trackEvent} />
      <DemoTravelsInfoPanels longInfo={props.longInfo} faq={props.faq} />
    </>
  );
}

function BackToSelectionButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className={DTS_GHOST_BUTTON_CLASS}
      style={DTS_BUTTON_STYLE}
      onClick={onClick}
    >
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 18l-6-6 6-6" />
      </svg>
      Terug naar overzicht
    </button>
  );
}

// Back through history when step 2 pushed an entry, so the browser's own
// Back button stays in step with this one.
function returnToSelection(state: BookingState) {
  if (window.history.state?.demoTravelsStep === 2) {
    window.history.back();
    return;
  }
  state.setBookingStep(1);
}

function handleTermsChange(state: BookingState, accepted: boolean) {
  state.setTermsAccepted(accepted);
  if (accepted) {
    state.setValidationErrors((previous) => ({ ...previous, terms: '' }));
  }
}

function StepTwoColumn({ props, state, handlers, trackEvent }: CheckoutContext) {
  return (
    <>
      <BackToSelectionButton onClick={() => returnToSelection(state)} />
      <DemoTravelsDetailsForm form={{ ...state, trackEvent }} />
      <DemoTravelsPayment
        paymentProviders={props.paymentProviders}
        paymentProvider={state.paymentProvider}
        setPaymentProvider={state.setPaymentProvider}
        termsAccepted={state.termsAccepted}
        onTermsChange={(accepted) => handleTermsChange(state, accepted)}
        termsError={state.validationErrors.terms}
        isBooking={state.isBooking}
        onBook={handlers.submitBooking}
        bookingError={state.bookingError}
        onDismissBookingError={() => state.setBookingError(null)}
        confirmationRequired={state.priceConfirmation !== null}
        trackEvent={trackEvent}
      />
    </>
  );
}

function useCheckoutContext(props: CustomCheckoutTemplateProps): CheckoutContext {
  const state = useBookingFormState({ personTypes: props.personTypes });
  const router = useRouter();
  const prices = calculateBookingPrices({ ...state, ...props });
  // The only analytics instance on the page (single React tree), so
  // view_item fires once; mirrorPageView keeps its default.
  const { trackEvent } = useBookingAnalytics(props.tripId || '', {
    tripSlug: props.tripSlug,
    tripName: props.trip.trip_name,
    bookingTotal: prices.total,
    ...buildTripEventValues({ startDate: props.trip.start_date, roomtypes: props.roomtypes }),
  });
  const handlers = useBookingHandlers(buildHandlerDeps({ props, state, trackEvent, router }));
  const discount = useTemplateDiscount(props, state, prices);
  useStepTwoHistory(state);
  return { props, state, handlers, trackEvent, prices, discount };
}

// Booking page of the demotravel.nl checkout on top of the shared booking
// engine (state, pricing, validation, submit). Desktop/mobile differ only in
// CSS: one tree, so every funnel event fires once.
export default function DemoTravelsBookingPage(props: CustomCheckoutTemplateProps) {
  const context = useCheckoutContext(props);
  const isDetailsStep = context.state.bookingStep === 2;
  return (
    <DemoTravelsShell org={props.org} contentWidth="wide">
      <DemoTravelsTripHeader
        tripName={props.trip.trip_name}
        startDate={props.trip.start_date}
        endDate={props.trip.end_date}
        durationDays={props.durationDays}
        formattedPrice={props.formattedPrice}
        hasPricedRooms={props.roomtypes.some((room) => (room.price_per_person || 0) > 0)}
      />
      <div className="grid grid-cols-1 items-start gap-7 min-[901px]:grid-cols-[3fr_2fr]">
        <div className="flex min-w-0 flex-col gap-5">
          {isDetailsStep ? <StepTwoColumn {...context} /> : <StepOneColumn {...context} />}
        </div>
        <div className="min-w-0 min-[901px]:sticky min-[901px]:top-[88px]">
          <DemoTravelsSummary {...buildSummaryProps(context)} />
        </div>
      </div>
    </DemoTravelsShell>
  );
}
