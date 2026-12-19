// Demo Travel checkout template: the pieces of the result pages (success, payment failed) of demotravel.nl.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { Icon } from './DemoTravelsIcons';
import { telHref } from './DemoTravelsUi';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';
import type { ReactNode } from 'react';

export type OverviewRow = [label: string, value: string];

// Frame of every result state: status tile, booking overview and next steps in one grid.
export function ResultPage({ children }: { children: ReactNode }) {
  return (
    <div className="result container">
      <div className="result-state">{children}</div>
    </div>
  );
}

export function ResultStatus(props: {
  icon: string;
  tone?: 'done' | 'alert';
  title: string;
  text: string;
  aside?: ReactNode;
  banner?: string | null;
  actions: ReactNode;
}) {
  const iconClass = props.tone
    ? `result-status__icon result-status__icon--${props.tone}`
    : 'result-status__icon';
  return (
    <section className="result-status">
      <span className={iconClass}>
        <Icon name={props.icon} />
      </span>
      <h1 className="result-status__title h1">{props.title}</h1>
      <p className="result-status__text">{props.text}</p>
      {props.aside && <p className="result-status__aside">{props.aside}</p>}
      {props.banner && (
        <p className="banner" role="alert">
          <Icon name="alert" />
          <span>{props.banner}</span>
        </p>
      )}
      <div className="result-status__actions">{props.actions}</div>
    </section>
  );
}

// "Boekingsoverzicht": the booking's numbers in the navy panel. The total stands out.
export function BookingOverview({ rows }: { rows: OverviewRow[] }) {
  return (
    <section className="overview panel" aria-label="Boekingsoverzicht">
      <h2 className="overview__title h3">Boekingsoverzicht</h2>
      <dl className="overview__rows">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className={
              label === 'Totaal bedrag' ? 'overview__row overview__row--total' : 'overview__row'
            }
          >
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const NEXT_STEPS = [
  'Stap 1: Controleer uw gegevens in de bevestigingsmail.',
  'Stap 2: U ontvangt een mail om uw gegevens en die van uw mede-reizigers in te vullen.',
  'Stap 3: Een aantal dagen voor vertrek ontvangt u een mail met een link om een account aan te maken in onze pelgrim-app.',
];

function ContactSentence({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.email && !org.phone) {
    return null;
  }
  return (
    <p className="result-contact">
      Voor vragen kunt u ons
      {org.email && (
        <>
          {' mailen op '}
          <a href={`mailto:${org.email}`}>{org.email}</a>
        </>
      )}
      {org.email && org.phone && ' of'}
      {org.phone && (
        <>
          {' bellen op '}
          <a href={telHref(org.phone)}>{org.phone}</a>
        </>
      )}
    </p>
  );
}

export function NextSteps({ org }: { org?: CustomTemplateOrgInfo }) {
  return (
    <div className="result-steps">
      <ul className="result-steps__list">
        {NEXT_STEPS.map((step) => {
          const [label, ...rest] = step.split(': ');
          return (
            <li key={step} className="result-steps__item">
              <span className="result-steps__mark" aria-hidden="true">
                <Icon name="check" />
              </span>
              <p className="result-steps__text">
                <strong>{label}:</strong> {rest.join(': ')}
              </p>
            </li>
          );
        })}
      </ul>
      {org && <ContactSentence org={org} />}
    </div>
  );
}

export function BackToTripsLink({ href, secondary }: { href: string; secondary?: boolean }) {
  return (
    <a
      className={secondary ? 'btn btn--secondary btn--lg' : 'btn btn--primary btn--lg'}
      href={href}
    >
      Terug naar reisinformatie
    </a>
  );
}
