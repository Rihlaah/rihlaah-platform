'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { type HajjWriteResult, sendHajjRequest } from '@/lib/repositories/hajj-dashboard-client';
import {
  findAddProblems,
  type HajjAddField,
  type HajjAddValues,
  isAddField,
} from '@/lib/services/hajj-registration-actions/add-form';
import { toE164OrOriginal } from '@/lib/utils/phone';

import type { AddedHajjRegistration } from '@/lib/services/hajj-registration-actions/manual-add-service';

// Card #770: "Registratie toevoegen". A refusal keeps the form; success gives the new registration.
// Card #764: the question about the package goes out right after it, when that is chosen.

const REGISTRATIONS = '/api/organizer/hajj/registrations';

export interface HajjAddRefusal {
  /** The sentence above the buttons, when no field can carry it. */
  message: string | null;
  fields: Partial<Record<HajjAddField, string>>;
}

export interface HajjAdded extends AddedHajjRegistration {
  email: string;
  question: 'sent' | 'failed' | 'notAsked';
}

type Refused = Extract<HajjWriteResult<unknown>, { ok: false }>;

function useRefusalTexts() {
  const translate = useTranslations('hajj.dashboard.add');
  const ofForm = (values: HajjAddValues): HajjAddRefusal | null => {
    const problems = Object.entries(findAddProblems(values));
    const fields = problems.map(([field, problem]) => [
      field,
      problem.key === 'phoneDigits'
        ? translate('problems.phoneDigits', { digits: problem.digits })
        : translate(`problems.${problem.key}`),
    ]);
    return fields.length ? { message: null, fields: Object.fromEntries(fields) } : null;
  };
  const ofAnswer = (result: Refused | null): HajjAddRefusal => {
    const refused = (result?.fields ?? []).filter(isAddField);
    const isPassport = result?.code === 'DUPLICATE_PASSPORT';
    const text = (isPassport && result.message) || translate('problems.check');
    return {
      message: refused.length ? null : (result?.message ?? translate('failed')),
      fields: Object.fromEntries(refused.map((field) => [field, text])),
    };
  };
  return { ofForm, ofAnswer };
}

export async function askForPackage(registrationId: string): Promise<HajjAdded['question']> {
  const path = `${REGISTRATIONS}/${encodeURIComponent(registrationId)}/package-link`;
  const result = await sendHajjRequest(path, 'POST', { step: 'package_check' }).catch(() => null);
  return result?.ok ? 'sent' : 'failed';
}

function postRegistration(season: string, values: HajjAddValues) {
  const body = { season, ...values, phone: toE164OrOriginal(values.phone) };
  return sendHajjRequest<AddedHajjRegistration>(REGISTRATIONS, 'POST', body).catch(() => null);
}

export function useHajjAddRegistration(seasonSlug: string) {
  const queryClient = useQueryClient();
  const texts = useRefusalTexts();
  const [sending, setSending] = useState(false);
  const [refusal, setRefusal] = useState<HajjAddRefusal | null>(null);
  const [added, setAdded] = useState<HajjAdded | null>(null);

  const send = async (values: HajjAddValues, askPackage: boolean) => {
    const result = await postRegistration(seasonSlug, values);
    if (!result?.ok) {
      setRefusal(texts.ofAnswer(result));
      return;
    }
    const question = askPackage ? await askForPackage(result.data.id) : 'notAsked';
    setAdded({ ...result.data, email: values.email.trim(), question });
    await queryClient.invalidateQueries({ queryKey: queryKeys.hajjDashboard.root });
  };

  const add = async (values: HajjAddValues, askPackage: boolean) => {
    const problems = texts.ofForm(values);
    setRefusal(problems);
    if (!problems) {
      setSending(true);
      await send(values, askPackage);
      setSending(false);
    }
  };

  return { add, sending, refusal, added };
}
