import Image from 'next/image';

import CelebrityHolidaysHadjFooter from './CelebrityHolidaysHadjFooter';
import { CHH_ASSETS, CHH_BUTTON_CLASS, CHH_COLORS, HOME_LINK } from './CelebrityHolidaysHadjTheme';
import { metropolis } from './MetropolisFont';

import type { CelebrityHolidaysHadjOrgInfo } from './CelebrityHolidaysHadjHeader';

export interface CelebrityHolidaysHadjNotFoundProps {
  org: CelebrityHolidaysHadjOrgInfo;
}

// The organization's website when known, else the Celebrity home page the
// header nav and footer already link to (organizations has no website column).
function homeHrefOf(org: CelebrityHolidaysHadjOrgInfo): string {
  return org.website ?? HOME_LINK.href;
}

// The reference 404 shows only the announcement bar above the page: no nav
// row. 12px / 24px on mobile, 18px / 27px from 768px.
function NotFoundAnnouncementBar() {
  return (
    <div
      className="w-full px-[10px] py-[10px] text-center md:px-[50px] md:py-[15px]"
      style={{ backgroundColor: CHH_COLORS.creamDeep }}
    >
      <p className="text-[12px] leading-[24px] md:text-[18px] md:leading-[27px]">
        <strong className="font-bold" style={{ color: CHH_COLORS.dark }}>
          GA OOK MEE OP &lsquo;UMRAH.
        </strong>{' '}
        <a
          href="https://celebrityhajj.nl/umrah-reizen/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold underline"
          style={{ color: CHH_COLORS.goldDark }}
        >
          BEKIJK DE PAKKETTEN!
        </a>
      </p>
    </div>
  );
}

// Centred 250px logo, 80px above the 404 row (50px below 1024px).
function NotFoundLogo({ org }: { org: CelebrityHolidaysHadjOrgInfo }) {
  return (
    <a href={homeHrefOf(org)} className="mb-[30px] lg:mb-[60px]">
      {org.logoUrl ? (
        <Image
          src={org.logoUrl}
          alt={org.companyName}
          width={250}
          height={58}
          className="h-auto w-[250px]"
        />
      ) : (
        <span
          className="text-2xl font-bold tracking-wide uppercase"
          style={{ color: CHH_COLORS.dark }}
        >
          {org.companyName}
        </span>
      )}
    </a>
  );
}

// The reference "404 404 404" row is one 1740x253 SVG at full width; below
// 768px it is 70px tall and cropped (object-fit: cover). Its transparent
// lower half sits under the heading (negative bottom margin).
function NotFoundNumbers() {
  return (
    <Image
      src={`${CHH_ASSETS}/404.svg`}
      alt=""
      width={1740}
      height={253}
      unoptimized
      priority
      className="-mb-[30px] h-[70px] w-full object-cover md:-mb-[48px] md:h-auto lg:-mb-[100px]"
    />
  );
}

// The reference heading is Dubai Medium, which reads as heavy as Metropolis
// Bold. The reference text box is 280px; our Metropolis runs slightly wider, so
// 290px from 768px keeps the reference's two-line wrap.
function NotFoundMessage() {
  return (
    <>
      <h1
        className="text-[28px] leading-[1.1] font-bold tracking-[-0.01em] md:text-[56px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Er is iets misgegaan
      </h1>
      <p
        className="w-[280px] text-[16px] leading-[27px] font-medium md:w-[290px] md:text-[20px]"
        style={{ color: CHH_COLORS.dark }}
      >
        Onze excuses, deze webpagina bestaat niet meer.
      </p>
    </>
  );
}

// Booking 404 for organizations on the "demo-travel" checkout template
// (card #558): a copy of celebrityhajj.nl/404 -- announcement bar, centred
// logo, the 404 row, message and a gold home button, then the shared footer.
export default function CelebrityHolidaysHadjNotFound({ org }: CelebrityHolidaysHadjNotFoundProps) {
  return (
    <div className={`min-h-screen overflow-x-hidden bg-white ${metropolis.className}`}>
      <NotFoundAnnouncementBar />
      <main className="flex flex-col items-center gap-5 pt-10 pb-[50px] text-center md:pb-[120px] lg:pt-[70px] lg:pb-[200px]">
        <NotFoundLogo org={org} />
        <NotFoundNumbers />
        <NotFoundMessage />
        <a
          href={homeHrefOf(org)}
          className={`mt-[30px] lg:mt-[60px] ${CHH_BUTTON_CLASS}`}
          style={{ backgroundColor: CHH_COLORS.gold }}
        >
          Terug naar home
        </a>
      </main>
      <CelebrityHolidaysHadjFooter org={org} />
    </div>
  );
}
