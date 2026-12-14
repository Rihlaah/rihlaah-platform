import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  bookingRowPaymentStatusKey,
  bookingStatusKey,
  paymentMethodKey,
  paymentStatusKey,
  paymentTypeKey,
} from '@/lib/utils/booking-label-keys';
import { mollieConnectReasonKey } from '@/lib/utils/mollie-connect-error-copy';
import {
  entityStatusKey,
  ORGANIZATION_LABEL_NAMESPACE,
  supportLevelKey,
} from '@/lib/utils/organization-labels';
import { detailStatusKey } from '@/lib/utils/pilgrim-detail-labels';
import { stripeConnectErrorKey } from '@/lib/utils/stripe-connect-copy';

// Card #703: helpers that RETURN a catalog key (`translate(entityStatusKey(x))`)
// are invisible to translator-keys-exist.test.ts. Two things break them: a key
// that the catalog does not hold, and a caller that opens another namespace than
// the one the key is relative to (`organization.page.page.supportLevels...`).
// This test calls every helper with every stored value it knows, checks the
// answer in all three catalogs, and checks the namespace at every call site.

const ROOT = path.resolve(__dirname, '../../../..');
const LOCALES = ['nl', 'en', 'ar'] as const;

type KeyHelper = (value: string | null) => string;

interface HelperSpec {
  name: string;
  helper: KeyHelper;
  /** The translator namespace the key is relative to. */
  namespace: string;
}

const STORED_VALUES = [
  ...['pending', 'initiated', 'requires_action', 'queued', 'paid', 'succeeded', 'failed'],
  ...['expired', 'refund_pending', 'refunded', 'cancelled', 'canceled', 'confirmed', 'unpaid'],
  ...['awaiting_payment', 'deposit_paid', 'overpaid', 'partially_refunded', 'active', 'inactive'],
  ...['invited', 'trial', 'none', 'email', 'email_support', 'priority', 'priority_support'],
  ...['phone', 'phone_support', 'cash', 'contant', 'bank_transfer', 'ideal', 'card', 'creditcard'],
  ...['credit_card', 'bancontact', 'link', 'payment_link', 'online', 'stripe', 'mollie'],
  ...['imported', 'other', 'deposit', 'remainder', 'full', 'refund', 'session', 'denied'],
  ...['state', 'exchange', 'no_profile', 'user', 'bogus', ''],
];

const HELPERS: HelperSpec[] = [
  { name: 'entityStatusKey', helper: entityStatusKey, namespace: ORGANIZATION_LABEL_NAMESPACE },
  { name: 'supportLevelKey', helper: supportLevelKey, namespace: ORGANIZATION_LABEL_NAMESPACE },
  { name: 'paymentStatusKey', helper: paymentStatusKey, namespace: 'bookings' },
  { name: 'bookingStatusKey', helper: bookingStatusKey, namespace: 'bookings' },
  { name: 'bookingRowPaymentStatusKey', helper: bookingRowPaymentStatusKey, namespace: 'bookings' },
  { name: 'paymentMethodKey', helper: paymentMethodKey, namespace: 'bookings' },
  { name: 'paymentTypeKey', helper: (value) => paymentTypeKey(value ?? ''), namespace: 'bookings' },
  { name: 'detailStatusKey', helper: detailStatusKey, namespace: 'pilgrims.detail' },
  { name: 'stripeConnectErrorKey', helper: stripeConnectErrorKey, namespace: 'organization' },
  { name: 'mollieConnectReasonKey', helper: mollieConnectReasonKey, namespace: 'organization' },
];

type Tree = { [key: string]: string | Tree };

function catalog(locale: string, file: string): Tree {
  return JSON.parse(
    readFileSync(path.join(ROOT, `src/lib/i18n/messages/${locale}/${file}.json`), 'utf8'),
  ) as Tree;
}

function resolvesIn(locale: string, namespace: string, key: string): boolean {
  const [file, ...rest] = namespace.split('.');
  let node: string | Tree | undefined = catalog(locale, file);
  for (const part of [...rest, ...key.split('.')]) {
    node = typeof node === 'object' ? node[part] : undefined;
  }
  return typeof node === 'string';
}

function answersOf({ helper }: HelperSpec): string[] {
  return [...new Set([null, ...STORED_VALUES].map((value) => helper(value)))];
}

describe.each(HELPERS)('$name', (spec) => {
  it.each(LOCALES)('answers keys that exist in %s under its namespace', (locale) => {
    const missing = answersOf(spec).filter((key) => !resolvesIn(locale, spec.namespace, key));

    expect(missing).toEqual([]);
  });
});

// `translate(helper(` must sit in a function whose `translate` opens the helper's namespace.
const TRANSLATOR_DECLARATION =
  /\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations|getRequestTranslator)\(\s*(?:'([\w.]+)'|([A-Z_]+))\s*\)/g;
const CHUNK_START =
  /^(?=(?:export\s|async\s|function\s|const\s|let\s|class\s|interface\s|type\s))/m;

function namespaceOfToken(quoted: string | undefined, constant: string | undefined): string {
  return (
    quoted ?? (constant === 'ORGANIZATION_LABEL_NAMESPACE' ? ORGANIZATION_LABEL_NAMESPACE : '?')
  );
}

function wrongNamespacesIn(file: string, text: string): string[] {
  const wrong: string[] = [];
  for (const chunk of text.split(CHUNK_START)) {
    const declarations = [...chunk.matchAll(TRANSLATOR_DECLARATION)];
    for (const { name, namespace } of HELPERS) {
      const call = new RegExp(`\\b([A-Za-z_$][\\w$]*)\\(\\s*${name}\\(`, 'g');
      for (const match of chunk.matchAll(call)) {
        const governing = declarations
          .filter((d) => d[1] === match[1] && (d.index ?? 0) < (match.index ?? 0))
          .pop();
        const actual = governing && namespaceOfToken(governing[2], governing[3]);
        if (governing && actual !== namespace) {
          wrong.push(`${file}: ${match[1]}(${name}(...)) opens "${actual}", wants "${namespace}"`);
        }
      }
    }
  }
  return wrong;
}

describe('call sites of the key helpers', () => {
  it('open the namespace the keys are relative to', () => {
    const files = execFileSync('git', ['ls-files', 'src'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((file) => /\.tsx?$/.test(file));

    const wrong = files.flatMap((file) =>
      wrongNamespacesIn(file, readFileSync(path.join(ROOT, file), 'utf8')),
    );

    expect(wrong).toEqual([]);
  });
});
