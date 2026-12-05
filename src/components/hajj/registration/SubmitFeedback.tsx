import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';

import type { SubmitError } from '@/hooks/useHajjRegistrationSubmit';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

function ContactLinks({ config }: { config: HajjRegistrationFormConfig }) {
  const whatsapp = whatsappLink(config.whatsappNumber);
  const links = [
    config.organizationEmail
      ? { href: `mailto:${config.organizationEmail}`, label: config.organizationEmail }
      : null,
    config.organizationPhone
      ? {
          href: `tel:${config.organizationPhone.replace(/\s/g, '')}`,
          label: config.organizationPhone,
        }
      : null,
    whatsapp ? { href: whatsapp, label: 'WhatsApp' } : null,
  ].filter((link): link is { href: string; label: string } => link !== null);
  if (!links.length) {
    return null;
  }
  return (
    <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-medium">
      {links.map((link) => (
        <a key={link.href} href={link.href} className="underline">
          {link.label}
        </a>
      ))}
    </p>
  );
}

/** What went wrong when sending; a duplicate also shows how to reach the organization. */
export default function SubmitFeedback({
  error,
  config,
}: {
  error: SubmitError | null;
  config: HajjRegistrationFormConfig;
}) {
  if (!error) {
    return null;
  }
  return (
    <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
      <p className="font-bold">{error.message}</p>
      {error.kind === 'duplicate' && <ContactLinks config={config} />}
    </div>
  );
}
