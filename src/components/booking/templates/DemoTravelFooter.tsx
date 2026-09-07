'use client';

import Image from 'next/image';

import { Phone } from 'lucide-react';

import { DT_COLORS } from './DemoTravelTheme';
import { formatDutchPhone } from './DemoTravelUi';

import type { DemoTravelOrgInfo } from './DemoTravelHeader';

const FOOTER_LINKS: string[][] = [
  ['Home', 'Reizen', 'Umrah', 'Blogs'],
  ['Over Ons', 'Vacatures', 'Veelgestelde vragen', 'Contact'],
];

function FooterBrand({ org }: { org: DemoTravelOrgInfo }) {
  return (
    <div className="max-w-sm">
      {org.logoUrl ? (
        <Image
          src={org.logoUrl}
          alt={org.companyName}
          width={180}
          height={48}
          className="h-10 w-auto object-contain"
        />
      ) : (
        <span className="text-lg font-bold uppercase" style={{ color: DT_COLORS.dark }}>
          {org.companyName}
        </span>
      )}
      <p className="mt-4 text-sm leading-relaxed" style={{ color: DT_COLORS.dark }}>
        Bij {org.companyName} bieden we unieke, zorgvuldig begeleide Umrah-reizen aan die je
        spirituele groei en persoonlijke ontwikkeling centraal stellen.
      </p>
      {org.phone && (
        <a
          href={`tel:${org.phone.replace(/\s/g, '')}`}
          className="mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium"
          style={{ borderColor: DT_COLORS.gold, color: DT_COLORS.dark }}
        >
          <Phone className="h-4 w-4" style={{ color: DT_COLORS.gold }} />
          App of bel {formatDutchPhone(org.phone)}
        </a>
      )}
    </div>
  );
}

function FooterLinkColumns() {
  return (
    <div className="flex gap-16">
      {FOOTER_LINKS.map((column) => (
        <ul key={column[0]} className="space-y-2">
          {column.map((item) => (
            <li key={item}>
              <a
                href="#"
                onClick={(event) => event.preventDefault()}
                className="text-sm transition-opacity hover:opacity-60"
                style={{ color: DT_COLORS.dark }}
              >
                {item}
              </a>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

function SocialIcon({ label, path }: { label: string; path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={DT_COLORS.dark}
      className="h-4 w-4"
      role="img"
      aria-label={label}
    >
      <path d={path} />
    </svg>
  );
}

const SOCIAL_ICONS = [
  {
    label: 'TikTok',
    path: 'M19.6 6.9a4.8 4.8 0 0 1-3.5-1.6v6.9a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.9a2.7 2.7 0 1 0 1.9 2.6V2h2.9a4.8 4.8 0 0 0 3.6 4.6v2.9z',
  },
  {
    label: 'Instagram',
    path: 'M12 4.3c2.5 0 2.8 0 3.8.1 2.5.1 3.7 1.3 3.8 3.8 0 1 .1 1.3.1 3.8s0 2.8-.1 3.8c-.1 2.5-1.3 3.7-3.8 3.8-1 0-1.3.1-3.8.1s-2.8 0-3.8-.1c-2.5-.1-3.7-1.3-3.8-3.8 0-1-.1-1.3-.1-3.8s0-2.8.1-3.8C4.5 5.7 5.7 4.5 8.2 4.4c1-.1 1.3-.1 3.8-.1zM12 2.5c-2.6 0-2.9 0-3.9.1-3.4.2-5.3 2-5.4 5.4-.1 1-.1 1.3-.1 3.9s0 2.9.1 3.9c.2 3.4 2 5.3 5.4 5.4 1 .1 1.3.1 3.9.1s2.9 0 3.9-.1c3.4-.2 5.3-2 5.4-5.4.1-1 .1-1.3.1-3.9s0-2.9-.1-3.9c-.2-3.4-2-5.3-5.4-5.4-1-.1-1.3-.1-3.9-.1zm0 4.6a4.9 4.9 0 1 0 0 9.7 4.9 4.9 0 0 0 0-9.7zm0 8a3.1 3.1 0 1 1 0-6.3 3.1 3.1 0 0 1 0 6.3zm5.1-8.2a1.1 1.1 0 1 0 0-2.3 1.1 1.1 0 0 0 0 2.3z',
  },
  {
    label: 'Facebook',
    path: 'M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.2H10V21h3.4z',
  },
];

function FooterBottomBar() {
  return (
    <div
      className="mt-10 flex flex-col items-center justify-between gap-4 border-t pt-6 sm:flex-row"
      style={{ borderColor: DT_COLORS.goldLight }}
    >
      <p className="text-xs" style={{ color: DT_COLORS.dark }}>
        Copyright {new Date().getFullYear()} | Privacy beleid | Algemene voorwaarden
      </p>
      <div className="flex items-center gap-4">
        {SOCIAL_ICONS.map((icon) => (
          <SocialIcon key={icon.label} label={icon.label} path={icon.path} />
        ))}
      </div>
    </div>
  );
}

export default function DemoTravelFooter({ org }: { org: DemoTravelOrgInfo }) {
  return (
    <footer className="mt-20" style={{ backgroundColor: DT_COLORS.cream }}>
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-10 lg:flex-row">
          <FooterBrand org={org} />
          <FooterLinkColumns />
        </div>
        <FooterBottomBar />
      </div>
    </footer>
  );
}
