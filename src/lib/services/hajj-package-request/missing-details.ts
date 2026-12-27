import 'server-only';

import { previewHajjConversionRpc } from '@/lib/repositories/hajj-conversion-repository';
import { missingLines } from '@/lib/services/hajj-package/page/package-missing';
import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';

import type { EmailLanguage } from '@/lib/email/email-language';
import type { HajjConversionPreviewRpc } from '@/lib/services/hajj-conversion/conversion-types';

// Card #764: what the customer still has to hand in, from the check the conversion does.

/** The missing details in the language of the mail. */
export type MissingLinesOf = (language: EmailLanguage) => string[];

/** What only the organiser can solve; the customer is not asked for it. */
const ORGANIZER_CODES = ['PACKAGE_TRIP_MISSING', 'DUPLICATE_PILGRIM', 'STATUS_NOT_PACKAGE_BOUGHT'];

export async function readMissingDetails(registrationId: string): Promise<{
  isComplete: boolean;
  linesOf: MissingLinesOf;
}> {
  const preview = await previewHajjConversionRpc(registrationId);
  if (!preview.ok) {
    throw new HajjRegistrationActionError(preview.code);
  }
  const missing = preview.data.missing.filter(({ code }) => !ORGANIZER_CODES.includes(code));
  return { isComplete: missing.length === 0, linesOf: linesOf(preview.data, missing) };
}

function linesOf(
  { persons }: HajjConversionPreviewRpc,
  missing: HajjConversionPreviewRpc['missing'],
): MissingLinesOf {
  const listed = persons.map((person, index) => ({
    id: person.person_id,
    sort_order: index,
    is_main_applicant: person.is_main_applicant,
    first_name: person.first_name ?? '',
    last_name: person.last_name ?? '',
  }));
  const items = missing.map(({ code, field, person_id, sort_order }) => ({
    code,
    field: field ?? undefined,
    person_id: person_id ?? undefined,
    sort_order: sort_order ?? undefined,
  }));
  return (language) =>
    missingLines({
      missing: items,
      persons: listed,
      copy: language.translateIn('hajj.public.package'),
    }).map((line) => line.text);
}
