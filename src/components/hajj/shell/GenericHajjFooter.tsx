import { useTranslations } from 'next-intl';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

const LINK = 'hover:underline';

// Footer of an organization without a custom Hajj template: the band of its default booking page,
// centred copyright with the contact links under it. The booking page's two terms / privacy links
// have no address on the Hajj page, so they are left out.
export default function GenericHajjFooter({ org }: { org: CustomTemplateOrgInfo }) {
  const translate = useTranslations('hajj.public.shell');
  return (
    <footer className="mt-auto w-full bg-[var(--hajj-band)] px-4 py-8 text-[var(--hajj-band-text)]">
      <div className="container mx-auto text-center">
        <p className="mb-4 font-medium">
          &copy; {new Date().getFullYear()} {org.companyName}
        </p>
        <div className="flex flex-wrap justify-center gap-6 text-sm">
          {org.email && (
            <a className={LINK} href={`mailto:${org.email}`}>
              {translate('contact')}
            </a>
          )}
          {org.phone && (
            <a className={LINK} dir="ltr" href={`tel:${org.phone.replace(/\s/g, '')}`}>
              {org.phone}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
