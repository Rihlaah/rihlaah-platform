import {
  INFORMAL_PACKAGE_NL,
  informalPackageCopyOf,
} from '@/lib/services/hajj-package/page/package-informal-copy';

import { INFORMAL_COPY_KEYS, informalCopyOf } from './informal-copy';

// Card #703: the Hajj API writes its sentences with "u" for every client. The Celebrity skin
// rewords those it has a "je" text for, recognised by the "u" text of the catalog.

type Values = Record<string, string>;

interface ServerText {
  /** Key below `hajj.public`. */
  key: string;
  informal: (values: Values) => string | null;
}

// The catalog groups whose texts the API sends, and the page's own sentence for a failed send.
const SERVER_KEY = /^(?:api|validation|nusuk\.messages|registration\.errors)\./;

const SERVER_TEXTS: readonly ServerText[] = [
  ...INFORMAL_COPY_KEYS.filter((key) => SERVER_KEY.test(key)).map((key) => ({
    key,
    informal: (values: Values) => informalCopyOf(key, values),
  })),
  ...Object.keys(INFORMAL_PACKAGE_NL)
    .filter((key) => SERVER_KEY.test(key))
    .map((key) => ({
      key: `package.${key}`,
      informal: (values: Values) => informalPackageCopyOf(key, values),
    })),
];

const PLACEHOLDER = /\{([A-Za-z]+)\}/;

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The values that turn `template` into `sentence`, or null when it cannot. */
function valuesIn(template: string, sentence: string): Values | null {
  // Splitting on the captured name alternates text and placeholder names.
  const parts = template.split(PLACEHOLDER);
  const names = parts.filter((_, index) => index % 2 === 1);
  const pattern = parts.map((part, index) => (index % 2 === 1 ? '(.+)' : literal(part))).join('');
  const found = new RegExp(`^${pattern}$`).exec(sentence);
  return found && Object.fromEntries(names.map((name, index) => [name, found[index + 1] ?? '']));
}

/** `formalText` reads the raw "u" text of a `hajj.public` key; other sentences stay as they are. */
export function informalSentenceOf(sentence: string, formalText: (key: string) => string): string {
  for (const { key, informal } of SERVER_TEXTS) {
    const values = valuesIn(formalText(key), sentence);
    if (values) {
      return informal(values) ?? sentence;
    }
  }
  return sentence;
}
