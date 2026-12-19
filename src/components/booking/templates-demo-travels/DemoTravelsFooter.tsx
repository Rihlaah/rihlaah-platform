// Demo Travel checkout template: the site footer of demotravel.nl, filled with the organization's own data.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { SITE_NAV_LINKS, SITE_TAGLINE } from '@/lib/utils/demo-travel-site-links';

import { DemoTravelsFooterMark } from './DemoTravelsBrandMark';
import { telHref } from './DemoTravelsUi';

import type { DemoTravelsSiteContext } from './DemoTravelsShell';
import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// The demotravel.nl footer text that is site copy, not organization data.
const OPENING_HOURS = ['ma t/m vr 09:00 - 17:00', 'za 10:00 - 14:00'];

function addressLines(org: CustomTemplateOrgInfo): string[] {
  const postalLine = [org.postalCode, org.city].filter(Boolean).join(' ');
  return [org.address, postalLine].filter((line): line is string => Boolean(line));
}

function legalLine(org: CustomTemplateOrgInfo): string {
  const parts = [`© ${new Date().getFullYear()} ${org.companyName}`];
  if (org.cocNumber) {
    parts.push(`KvK ${org.cocNumber}`);
  }
  if (org.vatNumber) {
    parts.push(`BTW ${org.vatNumber}`);
  }
  return parts.join(' · ');
}

function ContactColumn({ org }: { org: CustomTemplateOrgInfo }) {
  const address = addressLines(org);
  return (
    <div className="footer-col">
      <p className="footer-col__title">Contact</p>
      {address.length > 0 && (
        <p className="footer-address">
          {address.map((line) => (
            <span key={line}>
              {line}
              <br />
            </span>
          ))}
        </p>
      )}
      {org.phone && (
        <a className="footer-link" href={telHref(org.phone)}>
          {org.phone}
        </a>
      )}
      {org.email && (
        <a className="footer-link" href={`mailto:${org.email}`}>
          {org.email}
        </a>
      )}
      <p className="footer-hours">
        {OPENING_HOURS.map((line) => (
          <span key={line}>
            {line}
            <br />
          </span>
        ))}
      </p>
    </div>
  );
}

export default function DemoTravelsFooter({
  org,
  site,
}: {
  org: CustomTemplateOrgInfo;
  site: DemoTravelsSiteContext;
}) {
  return (
    <footer className="site-footer container">
      <div className="footer-tile">
        <div className="footer-brand">
          <DemoTravelsFooterMark className="footer-brand__mark" width={32} height={36} />
          <p className="footer-brand__line">{SITE_TAGLINE}</p>
        </div>
        <div className="footer-cols">
          <nav className="footer-col" aria-label="Footer">
            <p className="footer-col__title">Pagina&apos;s</p>
            {SITE_NAV_LINKS.map((link) => (
              <a
                key={link.path}
                className="footer-link"
                href={`${site.linkBase}${link.path}`}
                aria-current={link.path === site.currentPath ? 'page' : undefined}
              >
                {link.label}
              </a>
            ))}
          </nav>
          <ContactColumn org={org} />
        </div>
        <p className="footer-copy">{legalLine(org)}</p>
      </div>
    </footer>
  );
}
