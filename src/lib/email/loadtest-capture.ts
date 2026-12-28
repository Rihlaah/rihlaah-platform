// Card #838: the rendered text of a suppressed mail to a loadtest-fixtures address, kept so a QA use
// case can read it (backend action loadtest-fixtures `mail_content`). Bucket, object name and JSON
// shape mirror rihlaah-backend supabase/functions/_shared/email/loadtest-capture.ts (card #836).
// A mail with any other recipient is never stored, and nothing is stored in production.
import { after } from 'next/server';

import { render } from '@react-email/render';

import { shouldSuppressEmail } from '@/lib/email/loadtest-suppression';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Resend } from 'resend';

type SendPayload = Parameters<Resend['emails']['send']>[0];

const CAPTURE_BUCKET = 'loadtest-mail';
const BUCKET_MISSING = /bucket not found/i;
const RUN_ADDRESS =
  /^lt-[a-z0-9-]+-(pilgrim|guide|organizer|admin|marketer|app_organizer)-\d{4}@loadtest\.rihlaah\.test$/;
// Develop, staging and local stacks. Production is deliberately absent.
const NON_PRODUCTION_SUPABASE_HOSTS = [
  'xrbciziqiuxjadendhdg.supabase.co',
  'wuvoglhagtozifrocfwy.supabase.co',
  'kong',
  '127.0.0.1',
  'localhost',
];

// The category is not part of what goes to the mail provider, so it travels beside the payload.
const categories = new WeakMap<object, string>();

export function tagMailCategory(payload: SendPayload, category: string): void {
  categories.set(payload, category);
}

function isNonProductionDatabase(): boolean {
  try {
    const { hostname } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
    return NON_PRODUCTION_SUPABASE_HOSTS.includes(hostname);
  } catch {
    return false;
  }
}

function listOf(value: string | string[] | undefined): string[] {
  return value ? [value].flat() : [];
}

function bareAddress(recipient: string): string {
  return (/<([^>]+)>/.exec(recipient)?.[1] ?? recipient).trim().toLowerCase();
}

/** The run addresses to keep the mail under; none unless every recipient is a fixture. */
function capturableAddresses({ to, cc, bcc }: SendPayload): string[] {
  const recipients = [to, cc, bcc].flatMap(listOf);
  if (!isNonProductionDatabase() || !shouldSuppressEmail(recipients)) {
    return [];
  }
  return [...new Set(recipients.map(bareAddress))].filter((address) => RUN_ADDRESS.test(address));
}

async function htmlOf(payload: SendPayload): Promise<string> {
  if (payload.html) {
    return payload.html;
  }
  return payload.react ? render(payload.react) : (payload.text ?? '');
}

async function upload(path: string, body: string) {
  const blob = new Blob([body], { type: 'application/json' });
  const { error } = await getSupabaseAdmin().storage.from(CAPTURE_BUCKET).upload(path, blob);
  return error;
}

/** The bucket is made on first use; test data only, so there is no migration for it. */
async function store(path: string, body: string): Promise<void> {
  let error = await upload(path, body);
  if (error && BUCKET_MISSING.test(error.message)) {
    await getSupabaseAdmin().storage.createBucket(CAPTURE_BUCKET, { public: false });
    error = await upload(path, body);
  }
  if (error) {
    throw new Error('upload refused');
  }
}

async function keepMail(payload: SendPayload, addresses: string[]): Promise<void> {
  const html = await htmlOf(payload);
  for (const address of addresses) {
    const now = Date.now();
    const stored = {
      to: address,
      from: payload.from ?? '',
      replyTo: listOf(payload.replyTo).join(', '),
      subject: payload.subject ?? '',
      html,
      category: categories.get(payload) ?? null,
      time: new Date(now).toISOString(),
    };
    await store(`${address}/${now}-${crypto.randomUUID()}.json`, JSON.stringify(stored));
  }
}

/** Never throws: a mail that cannot be kept changes nothing for the sender. */
export async function captureSuppressedMail(payload: SendPayload): Promise<void> {
  try {
    const addresses = capturableAddresses(payload);
    if (addresses.length > 0) {
      await keepMail(payload, addresses);
    }
  } catch (error) {
    // Only the error's name: its message could quote the mail.
    console.warn(`[loadtest-capture] mail not kept: ${(error as Error).name}`);
  }
}

/** Keeps the mail after the response, so the send path never waits for the storage. */
export function keepSuppressedMail(payload: SendPayload): void {
  const task = captureSuppressedMail(payload);
  try {
    after(task);
  } catch {
    // Outside a request there is nothing to keep alive: the task runs on its own.
  }
}
