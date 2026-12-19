// Demo Travel checkout template: the site footer of demotravel.nl, filled with the organization's own data.
// Not related to the Celebrity Holidays Hadj `CelebrityHolidaysHadj*` files under templates/.

import { SITE_NAV_LINKS } from '@/lib/utils/demo-travel-site-links';

import { DemoTravelsFooterMark } from './DemoTravelsBrandMark';
import { telHref } from './DemoTravelsUi';

import type { DemoTravelsSiteContext } from './DemoTravelsShell';
import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

function ContactColumn({ org }: { org: CustomTemplateOrgInfo }) {
  if (!org.phone && !org.email) {
    return null;
  }
  return (
    <div className="footer-col">
      <p className="footer-col__title">Contact</p>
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
          <p className="footer-brand__line">{org.companyName}</p>
        </div>
        <div className="footer-cols">
          <nav className="footer-col" aria-label="Footer">
            <p className="footer-col__title">Pagina&apos;s</p>
            {SITE_NAV_LINKS.map((link) => (
              <a key={link.path} className="footer-link" href={`${site.linkBase}${link.path}`}>
                {link.label}
              </a>
            ))}
          </nav>
          <ContactColumn org={org} />
        </div>
        <p className="footer-copy">
          © {new Date().getFullYear()} {org.companyName}
        </p>
      </div>
    </footer>
  );
}
