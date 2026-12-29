import {
  type RecipientLocaleQuery,
  resolveRecipientLocale,
} from '@/lib/repositories/locale/recipient-locale-repository';

import { type EmailLanguage, emailLanguageFor } from './email-language';

// Card #703: a mail is written in the language of its RECIPIENT, never of the
// person or job that triggers it: chosen language -> last resolved language ->
// organisation default -> English (resolve_recipient_locale). Every sender
// asks here, for mails triggered by a visitor, an organizer, a webhook or a
// cron job alike. A failed lookup is handled in the repository.

/** The language of one recipient of one organisation. */
export async function resolveEmailLanguage(query: RecipientLocaleQuery): Promise<EmailLanguage> {
  return emailLanguageFor(await resolveRecipientLocale(query));
}

export interface MailRecipient {
  address: string;
  role: 'to' | 'cc';
  query: RecipientLocaleQuery;
}

export interface RecipientLanguageGroup {
  language: EmailLanguage;
  to: string[];
  cc: string[];
}

function groupOf(groups: Map<string, RecipientLanguageGroup>, language: EmailLanguage) {
  const existing = groups.get(language.locale);
  if (existing) {
    return existing;
  }
  const created: RecipientLanguageGroup = { language, to: [], cc: [] };
  groups.set(language.locale, created);
  return created;
}

// A group that only holds copies sends them as its main recipients.
function withMainRecipient(group: RecipientLanguageGroup): RecipientLanguageGroup {
  return group.to.length > 0 ? group : { ...group, to: group.cc, cc: [] };
}

/**
 * Groups the recipients of one mail by language, in the order they first
 * appear. One mail to recipients in different languages becomes one send per
 * group; never one mixed mail.
 */
export async function groupRecipientsByLanguage(
  recipients: MailRecipient[],
): Promise<RecipientLanguageGroup[]> {
  const languages = await Promise.all(
    recipients.map((recipient) => resolveEmailLanguage(recipient.query)),
  );
  const groups = new Map<string, RecipientLanguageGroup>();
  recipients.forEach((recipient, index) => {
    groupOf(groups, languages[index])[recipient.role].push(recipient.address);
  });
  return [...groups.values()].map(withMainRecipient);
}
