'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { hajjFieldId } from '@/lib/utils/hajj-registration-ui';

import type { FieldErrors } from '@/lib/services/hajj-registration-form/registration-form-validation';

function SummaryBox({ entries }: { entries: Array<[string, string]> }) {
  const translate = useTranslations('hajj.public.registration.errors');
  const boxRef = useRef<HTMLDivElement>(null);
  // Mounted on every failed send (keyed on the attempt): move the keyboard focus here so the links
  // come next.
  useEffect(() => {
    boxRef.current?.focus();
  }, []);
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="alert"
      className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
    >
      <p className="font-bold">{translate('summary', { count: entries.length })}</p>
      <ul className="mt-2 list-disc space-y-1 ps-5 text-[15px]">
        {entries.map(([path, message]) => (
          <li key={path}>
            <a href={`#${hajjFieldId(path)}`} className="underline">
              {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lists the errors of the form with links to their fields; focused and announced. */
export default function ErrorSummary({
  errors,
  attempt,
}: {
  errors: FieldErrors;
  attempt: number;
}) {
  const entries = Object.entries(errors);
  return entries.length ? <SummaryBox key={attempt} entries={entries} /> : null;
}
