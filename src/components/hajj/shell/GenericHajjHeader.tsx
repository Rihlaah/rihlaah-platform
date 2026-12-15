import Image from 'next/image';
import { useTranslations } from 'next-intl';

import LanguageSwitcher from '@/components/i18n/LanguageSwitcher';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// Header of an organization without a custom Hajj template: the band of its default booking page
// (PublicPageLayout): 260 px high on a phone with the logo centred, 600 px from 1024 px with a big
// logo top left (top right in Arabic). The hero overlaps the lower part of the band. The band colour
// is --hajj-band. Card #703: only this generic skin offers the language choice; an organization's own
// skin stays Dutch.
export default function GenericHajjHeader({ org }: { org: CustomTemplateOrgInfo }) {
  const translate = useTranslations('hajj.public.shell');
  const logoAlt = translate('logoAlt', { name: org.companyName });
  return (
    <div className="relative">
      <div className="absolute end-2 top-2 z-20 lg:end-4 lg:top-4">
        <LanguageSwitcher />
      </div>
      <header className="relative z-0 flex h-[260px] w-full items-start justify-center bg-[var(--hajj-band)] pt-8 shadow-md lg:hidden">
        {org.logoUrl ? (
          <div className="relative h-16 w-48">
            <Image src={org.logoUrl} alt={logoAlt} fill className="object-contain" priority />
          </div>
        ) : (
          <p className="mt-4 text-xl font-bold text-[var(--hajj-band-text)]">
            <bdi>{org.companyName}</bdi>
          </p>
        )}
      </header>
      <header className="relative z-0 hidden h-[600px] w-full bg-[var(--hajj-band)] shadow-md lg:block">
        <div className="w-full px-4 pt-6 sm:px-6 lg:px-12">
          <div className="ms-12 flex justify-start">
            {org.logoUrl ? (
              <div className="relative h-48 w-[450px]">
                <Image
                  src={org.logoUrl}
                  alt={logoAlt}
                  fill
                  className="object-contain object-left rtl:object-right"
                  priority
                />
              </div>
            ) : (
              <p className="text-2xl font-bold text-[var(--hajj-band-text)]">
                <bdi>{org.companyName}</bdi>
              </p>
            )}
          </div>
        </div>
      </header>
    </div>
  );
}
