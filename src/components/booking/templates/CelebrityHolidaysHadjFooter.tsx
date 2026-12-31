'use client';

import Image from 'next/image';

import { CHH_COLORS, CHH_CONTAINER, HOME_LINK } from './CelebrityHolidaysHadjTheme';
import { formatDutchPhone, PhoneIcon } from './CelebrityHolidaysHadjUi';

import type { CelebrityHolidaysHadjOrgInfo } from './CelebrityHolidaysHadjHeader';

interface FooterLinkItem {
  label: string;
  href: string;
}

// Real absolute URLs from the celebrityhajj.nl footer (spec §6).
const FOOTER_LINK_COLUMNS: FooterLinkItem[][] = [
  [
    { label: 'Home', href: 'https://celebrityhajj.nl/' },
    { label: 'Reizen', href: 'https://celebrityhajj.nl/umrah-reizen/' },
    { label: 'Umrah', href: 'https://celebrityhajj.nl/umrah/' },
    { label: 'Blogs', href: 'https://celebrityhajj.nl/blog/' },
  ],
  [
    { label: 'Over Ons', href: 'https://celebrityhajj.nl/over-ons/' },
    { label: 'Vacatures', href: 'https://celebrityhajj.nl/vacatures/' },
    { label: 'Veelgestelde vragen', href: 'https://celebrityhajj.nl/veelgestelde-vragen/' },
    { label: 'Contact', href: 'https://celebrityhajj.nl/contact/' },
  ],
];

// Brand column (card #221): 220px logo, the 18px / 27px muted blurb 30px
// below it (430px wide on the reference), then the phone pill 30px lower.
function FooterBrand({ org }: { org: CelebrityHolidaysHadjOrgInfo }) {
  return (
    <div className="max-w-[430px]">
      <a href={HOME_LINK.href} className="inline-block">
        {org.logoUrl ? (
          <Image
            src={org.logoUrl}
            unoptimized
            alt={org.companyName}
            width={220}
            height={51}
            className="h-auto w-[151px] sm:w-[220px]"
          />
        ) : (
          <span className="text-lg font-bold uppercase" style={{ color: CHH_COLORS.dark }}>
            {org.companyName}
          </span>
        )}
      </a>
      <p className="mt-[30px] text-[18px] leading-[27px]" style={{ color: CHH_COLORS.muted }}>
        Bij {org.companyName} bieden we unieke, zorgvuldig begeleide Umrah-reizen aan die je
        spirituele groei en persoonlijke ontwikkeling centraal stellen.
      </p>
      {org.phone && (
        <a
          href={`tel:${org.phone.replace(/\s/g, '')}`}
          className="mt-[30px] inline-flex h-12 items-center gap-[10px] rounded-[15px] px-[25px] text-[18px] leading-[18px] font-medium tracking-[0.01em] whitespace-nowrap transition-transform duration-200 hover:-translate-y-0.5"
          style={{ backgroundColor: CHH_COLORS.creamDeep, color: CHH_COLORS.dark }}
        >
          <PhoneIcon className="h-6 w-6" />
          App of bel {formatDutchPhone(org.phone)}
        </a>
      )}
    </div>
  );
}

// Two link columns 40px apart; 18px / 27px muted links with 5px between rows.
function FooterLinkColumns() {
  return (
    <div className="flex gap-10">
      {FOOTER_LINK_COLUMNS.map((column) => (
        <ul key={column[0].label}>
          {column.map((item) => (
            <li key={item.label} className="pb-[5px]">
              {/* Color as a Tailwind class (not inline style) so the hover
                  state actually applies -- inline style on the same
                  property always beats a class, hover included. */}
              <a
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[18px] leading-[27px] text-[#6A6965] transition-colors hover:text-[#231F20]"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

// aria-hidden: the accessible name comes from the wrapping <a>'s aria-label.
function SocialIcon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={CHH_COLORS.dark}
      className="h-[25px] w-[25px]"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

// Real hrefs to the celebrityhajj.nl social profiles (spec §6). Flat icons,
// no background, 25px each with a 15px gap (spec §5).
const SOCIAL_LINKS = [
  {
    label: 'TikTok',
    href: 'https://www.tiktok.com/@celebrityhajj',
    path: 'M19.6 6.9a4.8 4.8 0 0 1-3.5-1.6v6.9a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.9a2.7 2.7 0 1 0 1.9 2.6V2h2.9a4.8 4.8 0 0 0 3.6 4.6v2.9z',
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/celebrityhajj/',
    path: 'M12 4.3c2.5 0 2.8 0 3.8.1 2.5.1 3.7 1.3 3.8 3.8 0 1 .1 1.3.1 3.8s0 2.8-.1 3.8c-.1 2.5-1.3 3.7-3.8 3.8-1 0-1.3.1-3.8.1s-2.8 0-3.8-.1c-2.5-.1-3.7-1.3-3.8-3.8 0-1-.1-1.3-.1-3.8s0-2.8.1-3.8C4.5 5.7 5.7 4.5 8.2 4.4c1-.1 1.3-.1 3.8-.1zM12 2.5c-2.6 0-2.9 0-3.9.1-3.4.2-5.3 2-5.4 5.4-.1 1-.1 1.3-.1 3.9s0 2.9.1 3.9c.2 3.4 2 5.3 5.4 5.4 1 .1 1.3.1 3.9.1s2.9 0 3.9-.1c3.4-.2 5.3-2 5.4-5.4.1-1 .1-1.3.1-3.9s0-2.9-.1-3.9c-.2-3.4-2-5.3-5.4-5.4-1-.1-1.3-.1-3.9-.1zm0 4.6a4.9 4.9 0 1 0 0 9.7 4.9 4.9 0 0 0 0-9.7zm0 8a3.1 3.1 0 1 1 0-6.3 3.1 3.1 0 0 1 0 6.3zm5.1-8.2a1.1 1.1 0 1 0 0-2.3 1.1 1.1 0 0 0 0 2.3z',
  },
  {
    label: 'Facebook',
    href: 'https://www.facebook.com/umrah.mekka',
    path: 'M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.2H10V21h3.4z',
  },
];

// Copyright bar: 2px gold rule 119px below the columns, 40px of padding
// above the 18px / 27px muted copyright line and the 25px social icons.
function FooterBottomBar() {
  return (
    <div
      className="mt-16 flex flex-col items-center justify-between gap-4 border-t-2 pt-10 sm:flex-row lg:mt-[119px]"
      style={{ borderColor: CHH_COLORS.gold }}
    >
      <p className="text-[18px] leading-[27px]" style={{ color: CHH_COLORS.muted }}>
        Copyright {new Date().getFullYear()} |{' '}
        <a href="/privacy/" className="underline-offset-2 hover:underline">
          Privacy beleid
        </a>{' '}
        |{' '}
        <a href="/algemene-voorwaarden/" className="underline-offset-2 hover:underline">
          Algemene voorwaarden
        </a>
      </p>
      <div className="flex items-center gap-[15px]">
        {SOCIAL_LINKS.map((icon) => (
          <a
            key={icon.label}
            href={icon.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={icon.label}
          >
            <SocialIcon path={icon.path} />
          </a>
        ))}
      </div>
    </div>
  );
}

// Reference footer (card #221): creamPale band, 122px of padding above the
// columns and 50px below the copyright bar.
export default function CelebrityHolidaysHadjFooter({
  org,
}: {
  org: CelebrityHolidaysHadjOrgInfo;
}) {
  return (
    <footer style={{ backgroundColor: CHH_COLORS.creamPale }}>
      <div className={`${CHH_CONTAINER} pt-16 pb-[50px] lg:pt-[122px]`}>
        <div className="flex flex-col justify-between gap-10 lg:flex-row">
          <FooterBrand org={org} />
          <FooterLinkColumns />
        </div>
        <FooterBottomBar />
      </div>
    </footer>
  );
}
