import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';
import { whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { useHajjFailureText } from '@/hooks/useHajjFailureText';

import type { SubmitError } from '@/hooks/useHajjRegistrationSubmit';
import type { HajjRegistrationFormConfig } from '@/lib/services/hajj-registration-form/registration-form-config';

interface ContactLink {
  href: string;
  label: string;
  // Card #687: only the WhatsApp link is counted (see HajjClickTracker).
  tracking?: Record<string, string>;
}

const WHATSAPP_TRACKING = {
  'data-hajj-event': 'whatsapp_click',
  'data-hajj-target': 'submit_feedback',
};

function ContactLinks({ config }: { config: HajjRegistrationFormConfig }) {
  const whatsapp = whatsappLink(config.whatsappNumber);
  const candidates: (ContactLink | null)[] = [
    config.organizationEmail
      ? { href: `mailto:${config.organizationEmail}`, label: config.organizationEmail }
      : null,
    config.organizationPhone
      ? {
          href: `tel:${config.organizationPhone.replace(/\s/g, '')}`,
          label: config.organizationPhone,
        }
      : null,
    whatsapp ? { href: whatsapp, label: 'WhatsApp', tracking: WHATSAPP_TRACKING } : null,
  ];
  const links = candidates.filter((link): link is ContactLink => link !== null);
  if (!links.length) {
    return null;
  }
  return (
    <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-medium">
      {links.map((link) => (
        <a key={link.href} href={link.href} dir="ltr" className="underline" {...link.tracking}>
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
  const failureText = useHajjFailureText();
  if (!error) {
    return null;
  }
  return (
    <div role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
      <p className="font-bold" data-ph-mask={quotesDocumentNumber(failureText(error)) || undefined}>
        {failureText(error)}
      </p>
      {error.kind === 'duplicate' && <ContactLinks config={config} />}
    </div>
  );
}
