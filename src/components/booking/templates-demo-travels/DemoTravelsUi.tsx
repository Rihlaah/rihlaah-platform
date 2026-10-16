// Demo Travels checkout template (demotravel.nl look).
// Not related to the Celebrity Hajj `DemoTravel*` files under templates/.

import Link from 'next/link';

import {
  DTS_BUTTON_STYLE,
  DTS_COLORS,
  DTS_FONT_SIZES,
  DTS_HEADING_STYLE,
  DTS_PRIMARY_PILL_CLASS,
  DTS_RADII,
  DTS_SECONDARY_PILL_CLASS,
  DTS_SHADOWS,
} from './DemoTravelsTheme';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';
import type { ReactNode } from 'react';

const EURO_FORMATTER = new Intl.NumberFormat('nl-NL', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// "€ 5.190,00"
export function formatEuro(amount: number): string {
  return EURO_FORMATTER.format(amount);
}

// tel: links accept only digits and a leading "+"; the Dutch "(0)" trunk
// prefix in "+31 (0)20 …" must not be dialled.
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\(0\)/g, '').replace(/[^+\d]/g, '')}`;
}

export function DemoTravelsHeading({ children }: { children: ReactNode }) {
  return (
    <h1 className="mt-0 mb-[8.8px] text-[26px] sm:text-[32px]" style={DTS_HEADING_STYLE}>
      {children}
    </h1>
  );
}

export function DemoTravelsCardTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="m-0"
      style={{ ...DTS_HEADING_STYLE, fontSize: DTS_FONT_SIZES.cardTitle }}
    >
      {children}
    </h2>
  );
}

export function MutedText({ children }: { children: ReactNode }) {
  return (
    <p
      className="mt-0 mb-[13.2px]"
      style={{ fontSize: DTS_FONT_SIZES.small, color: DTS_COLORS.muted }}
    >
      {children}
    </p>
  );
}

// Frosted warm-beige card (.card.elev-sm) sitting on the page haze.
export function DemoTravelsCard({
  labelledBy,
  children,
}: {
  labelledBy: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="mt-5 flex flex-col gap-[14px] p-[18px] backdrop-blur-md sm:p-[26px]"
      style={{
        background: DTS_COLORS.surfaceFrosted,
        borderRadius: DTS_RADII.medium,
        boxShadow: DTS_SHADOWS.small,
      }}
    >
      {children}
    </section>
  );
}

export interface OverviewRow {
  label: string;
  value: string;
}

export function OverviewRows({ rows }: { rows: OverviewRow[] }) {
  return (
    <dl className="m-0 flex flex-col">
      {rows.map((row, index) => (
        <div
          key={row.label}
          className="flex justify-between gap-4 py-[9px]"
          style={{
            fontSize: DTS_FONT_SIZES.base,
            borderTop: index === 0 ? 'none' : `1px solid ${DTS_COLORS.divider}`,
          }}
        >
          <dt style={{ color: DTS_COLORS.muted }}>{row.label}</dt>
          <dd className="m-0 min-w-0 text-right break-words">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BookingOverviewCard({ rows }: { rows: OverviewRow[] }) {
  return (
    <DemoTravelsCard labelledBy="dts-booking-overview">
      <DemoTravelsCardTitle id="dts-booking-overview">Boekingsoverzicht</DemoTravelsCardTitle>
      <OverviewRows rows={rows} />
    </DemoTravelsCard>
  );
}

export function GoldCheckIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke={DTS_COLORS.gold}
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-[3px] shrink-0"
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function PhoneIcon() {
  return (
    <svg
      aria-hidden="true"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13 1 .36 1.98.68 2.93a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.15-1.15a2 2 0 0 1 2.11-.45c.95.32 1.93.55 2.93.68A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

const PILL_STYLE = { ...DTS_BUTTON_STYLE, paddingInline: 22, boxShadow: DTS_SHADOWS.small };

export function PrimaryPillLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={DTS_PRIMARY_PILL_CLASS} style={PILL_STYLE}>
      {children}
    </Link>
  );
}

export function SecondaryPillLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={DTS_SECONDARY_PILL_CLASS} style={DTS_BUTTON_STYLE}>
      {children}
    </Link>
  );
}

export function PrimaryPillButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${DTS_PRIMARY_PILL_CLASS} cursor-pointer border-0`}
      style={PILL_STYLE}
    >
      {children}
    </button>
  );
}

function ContactLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="font-medium no-underline hover:underline"
      style={{ color: DTS_COLORS.navy }}
    >
      {children}
    </a>
  );
}

// "Voor vragen kunt u ons mailen op … of bellen op …", reduced to whatever
// contact details the organization has filled in.
export function ContactLine({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.email && !org.phone) {
    return null;
  }
  return (
    <p className="mt-6 mb-[13.2px]" style={{ fontSize: DTS_FONT_SIZES.base }}>
      Voor vragen kunt u ons {org.email && 'mailen op '}
      {org.email && <ContactLink href={`mailto:${org.email}`}>{org.email}</ContactLink>}
      {org.email && org.phone && ' of '}
      {org.phone && 'bellen op '}
      {org.phone && <ContactLink href={telHref(org.phone)}>{org.phone}</ContactLink>}
    </p>
  );
}
