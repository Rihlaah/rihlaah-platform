'use client';

// Demo Travel checkout template: the 404 of the demotravel.nl site, for an unknown trip.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { useEffect, useState } from 'react';

import { resolveSiteLinkBase } from '@/lib/utils/demo-travel-site-links';

import DemoTravelsShell from './DemoTravelsShell';
import { telHref } from './DemoTravelsUi';

import type {
  CustomNotFoundTemplateProps,
  CustomTemplateOrgInfo,
} from '@/components/booking/templates/TemplateRegistry';

function HelpContact({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.phone && !org.email) {
    return null;
  }
  return (
    <p className="notfound-help__contact">
      Hulp nodig?
      {org.phone && (
        <>
          {' Bel '}
          <a href={telHref(org.phone)}>{org.phone}</a>
        </>
      )}
      {org.phone && org.email && ' of mail '}
      {!org.phone && ' Mail '}
      {org.email && <a href={`mailto:${org.email}`}>{org.email}</a>}
    </p>
  );
}

function useLinkBase(org: CustomTemplateOrgInfo): string {
  const [linkBase, setLinkBase] = useState('');
  useEffect(() => {
    setLinkBase(resolveSiteLinkBase(window.location.pathname, org.website));
  }, [org.website]);
  return linkBase;
}

// Booking-host 404: the site's header and footer around the "Pagina niet gevonden" tile.
export default function DemoTravelsNotFoundPage({ org }: CustomNotFoundTemplateProps) {
  const linkBase = useLinkBase(org);
  return (
    <DemoTravelsShell org={org}>
      <div className="container">
        <section className="notfound panel" aria-labelledby="nf-title">
          <div className="notfound__text">
            <span className="chip chip--ghost">404</span>
            <h1 className="h1" id="nf-title">
              Pagina niet gevonden
            </h1>
            <p className="lead">De pagina die u zoekt bestaat niet (meer) of is verplaatst.</p>
          </div>
        </section>
        <section className="notfound-help">
          <div className="notfound-help__body">
            <p className="notfound-help__line">
              Geen zorgen — onze Umrah-reizen staan voor u klaar. Kies een reis of ga terug naar de
              startpagina.
            </p>
            <div className="notfound-help__actions">
              <a className="btn btn--primary btn--lg" href={`${linkBase}/umrah-reizen`}>
                Bekijk onze Umrah-reizen
              </a>
              <a className="btn-text" href={`${linkBase}/`}>
                Terug naar home
              </a>
            </div>
          </div>
          <HelpContact org={org} />
        </section>
      </div>
    </DemoTravelsShell>
  );
}
