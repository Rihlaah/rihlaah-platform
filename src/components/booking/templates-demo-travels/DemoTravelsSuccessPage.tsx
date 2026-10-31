// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import DemoTravelsShell from './DemoTravelsShell';
import { DTS_FONT_SIZES } from './DemoTravelsTheme';
import {
  BookingOverviewCard,
  ContactLine,
  DemoTravelsHeading,
  formatEuro,
  GoldCheckIcon,
  MutedText,
  type OverviewRow,
  PrimaryPillLink,
} from './DemoTravelsUi';

import type {
  CustomSuccessTemplateProps,
  CustomTemplateBookingSummary,
} from '@/components/booking/templates/TemplateRegistry';

const NEXT_STEPS = [
  'Stap 1: Controleer uw gegevens in de bevestigingsmail.',
  'Stap 2: U ontvangt een mail om uw gegevens en die van uw mede-reizigers in te vullen.',
  'Stap 3: Een aantal dagen voor vertrek ontvangt u een mail met een link om een account aan te maken in onze pelgrim-app.',
];

function buildSuccessRows(booking: CustomTemplateBookingSummary): OverviewRow[] {
  return [
    { label: 'Boekingsnummer', value: booking.bookingNumber },
    { label: 'Reis', value: booking.tripName },
    { label: 'Reisdata', value: booking.dateRange },
    { label: 'Aantal reizigers', value: String(booking.travelersCount) },
    { label: 'Totaal bedrag', value: formatEuro(booking.totalAmount) },
    { label: 'Betaald', value: formatEuro(booking.paidAmount) },
    { label: 'Openstaand', value: formatEuro(Math.max(0, booking.outstandingAmount)) },
    { label: 'Betaalmethode', value: booking.paymentMethodLabel },
  ];
}

const PAID_INTRO =
  'We hebben uw betaling ontvangen en uw boeking is bevestigd. U ontvangt binnen enkele minuten een boekingsbevestiging per mail.';
const CASH_INTRO =
  'Uw boeking is ontvangen. U betaalt contant op kantoor. U ontvangt binnen enkele minuten een boekingsbevestiging per mail.';

function SuccessIntro({ email, isCashBooking }: { email: string | null; isCashBooking: boolean }) {
  return (
    <>
      <DemoTravelsHeading>
        {isCashBooking ? 'Bedankt voor uw boeking!' : 'Bedankt! Uw boeking is succesvol afgerond.'}
      </DemoTravelsHeading>
      <p className="mt-0 mb-[13.2px]" style={{ fontSize: DTS_FONT_SIZES.body }}>
        {isCashBooking ? CASH_INTRO : PAID_INTRO}
      </p>
      <MutedText>
        Geen e-mail ontvangen? Controleer uw spamfolder
        {email ? (
          <>
            {' '}
            of neem contact op met <strong className="font-medium">{email}</strong>
          </>
        ) : (
          '.'
        )}
      </MutedText>
    </>
  );
}

function NextSteps() {
  return (
    <ul className="m-0 mt-6 flex list-none flex-col gap-2 p-0">
      {NEXT_STEPS.map((step) => (
        <li
          key={step}
          className="flex items-start gap-2.5"
          style={{ fontSize: DTS_FONT_SIZES.base }}
        >
          <GoldCheckIcon />
          <span>{step}</span>
        </li>
      ))}
    </ul>
  );
}

// Thank-you page of the demotravel.nl checkout (reference screenshot
// 2026-10-16): one 760px column on the page haze. Analytics and the
// purchase tracker are rendered by BookingSuccessPage, not here.
export default function DemoTravelsSuccessPage({
  org,
  returnLink,
  booking,
  isCashBooking,
}: CustomSuccessTemplateProps) {
  return (
    <DemoTravelsShell org={org}>
      <SuccessIntro email={org.email} isCashBooking={isCashBooking} />
      <BookingOverviewCard rows={buildSuccessRows(booking)} />
      <NextSteps />
      <ContactLine org={org} />
      <div className="mt-2">
        <PrimaryPillLink href={returnLink}>Terug naar reisinformatie</PrimaryPillLink>
      </div>
    </DemoTravelsShell>
  );
}
