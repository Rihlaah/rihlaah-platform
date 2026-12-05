import Image from 'next/image';

import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

// Header of an organization without a custom Hajj template: its logo (or name)
// on its header background colour.
export default function GenericHajjHeader({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <header
      className="border-b"
      style={{ backgroundColor: 'var(--hajj-surface-deep)', borderColor: 'var(--hajj-line)' }}
    >
      <div className="mx-auto flex w-full max-w-[1200px] items-center px-5 py-4 lg:px-10">
        {org.logoUrl ? (
          <Image
            src={org.logoUrl}
            alt={org.companyName}
            width={200}
            height={56}
            className="h-auto max-h-14 w-auto max-w-[200px] object-contain"
            priority
          />
        ) : (
          <span className="text-xl font-bold" style={{ color: 'var(--hajj-ink)' }}>
            {org.companyName}
          </span>
        )}
      </div>
    </header>
  );
}
