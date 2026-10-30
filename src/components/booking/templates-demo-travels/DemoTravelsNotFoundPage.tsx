// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Hajj `DemoTravel*` files under templates/.

import { DEMO_TRAVELS_FONT_VARIABLES } from './DemoTravelsFonts';
import DemoTravelsFooter from './DemoTravelsFooter';
import DemoTravelsHeader from './DemoTravelsHeader';
import {
  DTS_BUTTON_STYLE,
  DTS_COLORS,
  DTS_FONT_FAMILIES,
  DTS_FONT_SIZES,
  DTS_HEADING_STYLE,
  DTS_PAGE_HAZE,
  DTS_PRIMARY_PILL_CLASS,
} from './DemoTravelsTheme';
import { telHref } from './DemoTravelsUi';

import type {
  CustomNotFoundTemplateProps,
  CustomTemplateOrgInfo,
} from '@/components/booking/templates/TemplateRegistry';

const FALLBACK_SITE_URL = 'https://www.demotravel.nl';
const COLUMN_MAX_WIDTH = 1280;

function resolveSiteUrls(org: CustomTemplateOrgInfo) {
  const base = (org.website ?? FALLBACK_SITE_URL).replace(/\/+$/, '');
  return { tripsUrl: `${base}/umrah-reizen`, homeUrl: `${base}/` };
}

// Full-bleed navy band; text centred on mobile, left in the column from sm up.
function NotFoundBand() {
  return (
    <section
      style={{ background: DTS_COLORS.navy }}
      className="px-5 py-5 sm:px-12 sm:pt-16 sm:pb-14"
    >
      <div
        className="mx-auto text-center sm:text-left"
        style={{ maxWidth: COLUMN_MAX_WIDTH, color: DTS_COLORS.background }}
      >
        <span
          className="inline-flex items-center"
          style={{
            fontSize: DTS_FONT_SIZES.caption,
            letterSpacing: '0.02em',
            padding: '3px 10px',
            borderRadius: 12,
            background: 'rgba(184, 147, 63, 0.25)',
            color: DTS_COLORS.noticeBackground,
          }}
        >
          404
        </span>
        <h1
          className="mt-[14px] mb-[8.8px]"
          style={{ ...DTS_HEADING_STYLE, color: DTS_COLORS.background, fontSize: 42 }}
        >
          Pagina niet gevonden
        </h1>
        <p
          className="mx-auto mt-0 mb-[13.2px] sm:mx-0"
          style={{ maxWidth: 560, color: DTS_COLORS.toggleOff, fontSize: DTS_FONT_SIZES.body }}
        >
          De pagina die u zoekt bestaat niet (meer) of is verplaatst.
        </p>
      </div>
    </section>
  );
}

function NotFoundActions({ tripsUrl, homeUrl }: { tripsUrl: string; homeUrl: string }) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-5">
      <a
        href={tripsUrl}
        className={DTS_PRIMARY_PILL_CLASS}
        style={{ ...DTS_BUTTON_STYLE, fontSize: DTS_FONT_SIZES.body, padding: '12px 28px' }}
      >
        Bekijk onze Umrah-reizen
      </a>
      <a
        href={homeUrl}
        className="underline underline-offset-[3px]"
        style={{ color: DTS_COLORS.navy }}
      >
        Terug naar home
      </a>
    </div>
  );
}

function NotFoundContactLine({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.phone && !org.email) {
    return null;
  }
  return (
    <>
      <hr
        className="mx-auto mt-10 mb-5 border-0"
        style={{ maxWidth: 320, height: 1, background: DTS_COLORS.divider }}
      />
      <p className="m-0" style={{ fontSize: DTS_FONT_SIZES.base, color: DTS_COLORS.muted }}>
        Hulp nodig?
        {org.phone && (
          <>
            {' Bel '}
            <a href={telHref(org.phone)} style={{ color: 'inherit' }}>
              {org.phone}
            </a>
          </>
        )}
        {org.phone && org.email && ' of mail '}
        {!org.phone && ' Mail '}
        {org.email && (
          <a href={`mailto:${org.email}`} style={{ color: 'inherit' }}>
            {org.email}
          </a>
        )}
      </p>
    </>
  );
}

function NotFoundBody({ org }: { org: CustomTemplateOrgInfo }) {
  const { tripsUrl, homeUrl } = resolveSiteUrls(org);
  return (
    <div
      className="mx-auto w-full px-5 pt-10 pb-14 text-center sm:px-12 sm:pt-[72px] sm:pb-24"
      style={{ maxWidth: COLUMN_MAX_WIDTH }}
    >
      <p
        className="m-0"
        style={{ fontFamily: DTS_FONT_FAMILIES.heading, fontSize: 18, color: DTS_COLORS.gold }}
      >
        — Umrah with care —
      </p>
      <p className="mx-auto mt-3 mb-7" style={{ maxWidth: 560, fontSize: 17 }}>
        Geen zorgen — onze Umrah-reizen staan voor u klaar. Kies een reis of ga terug naar de
        startpagina.
      </p>
      <NotFoundActions tripsUrl={tripsUrl} homeUrl={homeUrl} />
      <NotFoundContactLine org={org} />
    </div>
  );
}

// Booking-host 404 in the demotravel.nl language: Demo Travels header and
// footer around a full-width navy band and a centred "go back" body.
export default function DemoTravelsNotFoundPage({ org }: CustomNotFoundTemplateProps) {
  return (
    <div
      className={`relative isolate flex min-h-screen flex-col antialiased ${DEMO_TRAVELS_FONT_VARIABLES}`}
      style={{
        background: DTS_COLORS.background,
        color: DTS_COLORS.navy,
        fontFamily: DTS_FONT_FAMILIES.body,
        fontSize: DTS_FONT_SIZES.body,
        lineHeight: 1.55,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
        style={{ backgroundImage: DTS_PAGE_HAZE }}
      />
      <DemoTravelsHeader org={org} />
      <main className="flex flex-1 flex-col">
        <NotFoundBand />
        <NotFoundBody org={org} />
      </main>
      <DemoTravelsFooter org={org} />
    </div>
  );
}
