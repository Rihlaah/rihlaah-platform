// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import {
  BackToTripsLink,
  BookingOverview,
  NextSteps,
  type OverviewRow,
  ResultPage,
  ResultStatus,
} from './DemoTravelsResult';
import DemoTravelsShell from './DemoTravelsShell';
import { formatEuro } from './DemoTravelsUi';

import type {
  CustomSuccessTemplateProps,
  CustomTemplateBookingSummary,
} from '@/components/booking/templates/TemplateRegistry';

function buildSuccessRows(booking: CustomTemplateBookingSummary): OverviewRow[] {
  return [
    ['Boekingsnummer', booking.bookingNumber],
    ['Reis', booking.tripName],
    ['Reisdata', booking.dateRange],
    ['Aantal reizigers', String(booking.travelersCount)],
    ['Totaal bedrag', formatEuro(booking.totalAmount)],
    ['Betaald', formatEuro(booking.paidAmount)],
    ['Openstaand', formatEuro(Math.max(0, booking.outstandingAmount))],
    ['Betaalmethode', booking.paymentMethodLabel],
  ];
}

const PAID_INTRO =
  'We hebben uw betaling ontvangen en uw boeking is bevestigd. U ontvangt binnen enkele minuten een boekingsbevestiging per mail.';
const CASH_INTRO =
  'Uw boeking is ontvangen. U betaalt contant op kantoor. U ontvangt binnen enkele minuten een boekingsbevestiging per mail.';

function MissingMailHint({ email }: { email: string | null }) {
  return (
    <>
      Geen e-mail ontvangen? Controleer uw spamfolder
      {email ? (
        <>
          {' of neem contact op met '}
          <a href={`mailto:${email}`}>{email}</a>
        </>
      ) : (
        '.'
      )}
    </>
  );
}

// Thank-you page of the demotravel.nl checkout. Analytics and the purchase tracker are rendered by
// BookingSuccessPage, not here.
export default function DemoTravelsSuccessPage({
  org,
  returnLink,
  booking,
  isCashBooking,
}: CustomSuccessTemplateProps) {
  return (
    <DemoTravelsShell org={org}>
      <ResultPage>
        <ResultStatus
          icon="check"
          tone="done"
          title={
            isCashBooking
              ? 'Bedankt voor uw boeking!'
              : 'Bedankt! Uw boeking is succesvol afgerond.'
          }
          text={isCashBooking ? CASH_INTRO : PAID_INTRO}
          aside={<MissingMailHint email={org.email} />}
          actions={<BackToTripsLink href={returnLink} />}
        />
        <BookingOverview rows={buildSuccessRows(booking)} />
        <NextSteps org={org} />
      </ResultPage>
    </DemoTravelsShell>
  );
}
