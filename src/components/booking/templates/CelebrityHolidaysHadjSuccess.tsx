import Image from 'next/image';

import CelebrityHolidaysHadjHeader, {
  type CelebrityHolidaysHadjOrgInfo,
} from './CelebrityHolidaysHadjHeader';
import CelebrityHolidaysHadjSuccessDecoration from './CelebrityHolidaysHadjSuccessDecoration';
import CelebrityHolidaysHadjSuccessSocialIcons from './CelebrityHolidaysHadjSuccessIcons';
import { CHH_COLORS } from './CelebrityHolidaysHadjTheme';
import { metropolis } from './MetropolisFont';

export interface CelebrityHolidaysHadjSuccessProps {
  org: CelebrityHolidaysHadjOrgInfo;
  isCashBooking?: boolean;
}

// Centered brand mark above the confirmation message -- larger than the
// header's nav-row logo (reference card #269), falling back to the company
// name when no logo has been uploaded yet.
function SuccessLogo({ org }: { org: CelebrityHolidaysHadjOrgInfo }) {
  if (!org.logoUrl) {
    return (
      <span
        className="text-2xl font-bold tracking-wide uppercase"
        style={{ color: CHH_COLORS.dark }}
      >
        {org.companyName}
      </span>
    );
  }
  return (
    <Image
      src={org.logoUrl}
      alt={org.companyName}
      width={280}
      height={65}
      className="h-auto w-[190px] sm:w-[280px]"
    />
  );
}

function CashNotice({ isCashBooking }: { isCashBooking: boolean }) {
  if (!isCashBooking) {
    return null;
  }
  return (
    <p
      className="mt-6 text-[16px] leading-[27px] font-medium sm:text-[18px]"
      style={{ color: CHH_COLORS.dark }}
    >
      Uw boeking is ontvangen. U betaalt contant op kantoor.
    </p>
  );
}

function SuccessMessage({ isCashBooking }: { isCashBooking: boolean }) {
  return (
    <div className="max-w-2xl">
      <h1
        className="text-[32px] leading-[1.1] font-bold sm:text-[48px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Je boeking is verwerkt!
      </h1>
      <CashNotice isCashBooking={isCashBooking} />
      <p
        className="mt-6 text-[16px] leading-[27px] sm:text-[18px]"
        style={{ color: CHH_COLORS.muted }}
      >
        Je ontvangt binnen enkele minuten een bevestiging van je boeking in de email die je hebt
        opgegeven. Mocht je deze niet ontvangen hebben, kijk dan voor de zekerheid ook in je folder
        voor ongewenste email of neem contact met ons op.
      </p>
    </div>
  );
}

function FollowUsSection() {
  return (
    <div>
      <h2
        className="text-[22px] leading-[1.1] font-medium sm:text-[38px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Volg ons in de tussentijd op
      </h2>
      <div className="mt-6">
        <CelebrityHolidaysHadjSuccessSocialIcons />
      </div>
    </div>
  );
}

// Booking-success page rendered for organizations on the "celebrity-holidays-hadj"
// checkout template (card #269) -- the Celebrity Holidays Hadj reference UI, reusing
// the shared site header and Metropolis type from the custom checkout
// template so both pages stay visually identical.
export default function CelebrityHolidaysHadjSuccess({
  org,
  isCashBooking = false,
}: CelebrityHolidaysHadjSuccessProps) {
  return (
    <div className={`min-h-screen bg-white ${metropolis.className}`}>
      <CelebrityHolidaysHadjHeader org={org} />
      <main className="px-5 pt-16 text-center sm:pt-24">
        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center gap-10">
          <SuccessLogo org={org} />
          <SuccessMessage isCashBooking={isCashBooking} />
          <FollowUsSection />
        </div>
        <div className="relative z-0 mx-auto -mt-16 h-[220px] w-full max-w-[1400px] sm:-mt-20 sm:h-[340px]">
          <CelebrityHolidaysHadjSuccessDecoration />
        </div>
      </main>
    </div>
  );
}
