import 'server-only';

import dutchCommon from '@/lib/i18n/messages/nl/common.json';
import { getServerTranslator } from '@/lib/i18n/server/server-messages';

// Card #703: the server actions on a pilgrim (resend the passport link, change
// a status, make independent) answer `{ success, message }` and the dashboard
// shows the message as it is. The services keep their Dutch sentences (tests and
// old callers compare with them); the action maps each one to its catalog key
// (common.server.pilgrimActions) and answers it in the language of the request.
// A sentence that is not in the catalog (a raw technical error) passes through.

const NAMESPACE = 'pilgrimActions';
const DUTCH_TEMPLATES = dutchCommon.server.pilgrimActions as Record<string, string>;
const PLACEHOLDER = /\{(\w+)\}/g;
const REGEX_SPECIALS = /[.*+?^${}()|[\]\\]/g;
const STATUS_LABEL_KEYS: Record<string, string> = {
  Complete: 'statusComplete',
  Incomplete: 'statusIncomplete',
};

interface MessageRule {
  key: string;
  names: string[];
  pattern: RegExp;
}

function ruleFor(key: string, template: string): MessageRule {
  const names: string[] = [];
  const source = template
    .split(PLACEHOLDER)
    .map((part, index) => {
      if (index % 2 === 1) {
        names.push(part);
        return '(.+)';
      }
      return part.replace(REGEX_SPECIALS, '\\$&');
    })
    .join('');
  return { key, names, pattern: new RegExp(`^${source}$`) };
}

const RULES = Object.entries(DUTCH_TEMPLATES).map(([key, template]) => ruleFor(key, template));

function valuesOf(rule: MessageRule, match: RegExpMatchArray): Record<string, string> {
  return Object.fromEntries(rule.names.map((name, index) => [name, match[index + 1]]));
}

async function localizedValues(
  rule: MessageRule,
  values: Record<string, string>,
): Promise<Record<string, string>> {
  const labelKey = rule.key === 'documentStatusUpdated' ? STATUS_LABEL_KEYS[values.status] : null;
  if (!labelKey) {
    return values;
  }
  return { ...values, status: (await getServerTranslator())(`${NAMESPACE}.${labelKey}`) };
}

/** The Dutch action message in the language of the request; anything else unchanged. */
export async function localizePilgrimActionMessage(message: string): Promise<string> {
  for (const rule of RULES) {
    const match = message.match(rule.pattern);
    if (match) {
      const values = await localizedValues(rule, valuesOf(rule, match));
      return (await getServerTranslator())(`${NAMESPACE}.${rule.key}`, values);
    }
  }
  return message;
}

/** The result of an action with its message in the language of the request. */
export async function localizePilgrimActionResult<Result extends { message: string }>(
  result: Result,
): Promise<Result> {
  return { ...result, message: await localizePilgrimActionMessage(result.message) };
}
