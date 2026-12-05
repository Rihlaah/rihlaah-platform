import type { CustomTemplateOrgInfo } from '@/components/booking/templates/TemplateRegistry';

export default function GenericHajjFooter({ org }: { org: CustomTemplateOrgInfo }) {
  return (
    <footer
      className="mt-16 border-t"
      style={{ backgroundColor: 'var(--hajj-surface-deep)', borderColor: 'var(--hajj-line)' }}
    >
      <div
        className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-3 px-5 py-8 text-sm lg:px-10"
        style={{ color: 'var(--hajj-muted)' }}
      >
        <span>
          &copy; {new Date().getFullYear()} {org.companyName}
        </span>
        <span className="flex flex-wrap gap-x-6 gap-y-2">
          {org.email && (
            <a className="underline" href={`mailto:${org.email}`}>
              {org.email}
            </a>
          )}
          {org.phone && (
            <a className="underline" href={`tel:${org.phone.replace(/\s/g, '')}`}>
              {org.phone}
            </a>
          )}
        </span>
      </div>
    </footer>
  );
}
