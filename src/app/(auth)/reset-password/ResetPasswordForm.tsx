'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { FormErrorBanner, PrimaryButton } from '@/components/auth/AuthFormParts';
import NewPasswordFields, { type NewPasswordValue } from '@/components/forms/NewPasswordFields';

import type { ResetPasswordFlow } from './useResetPasswordFlow';

const EMPTY_VALUE: NewPasswordValue = { password: '', valid: false };

type FormProps = Pick<
  ResetPasswordFlow,
  'submitting' | 'submitError' | 'serverProblems' | 'submit'
>;

export default function ResetPasswordForm({
  submitting,
  submitError,
  serverProblems,
  submit,
}: FormProps) {
  const translate = useTranslations('auth.resetPassword');
  const [value, setValue] = useState<NewPasswordValue>(EMPTY_VALUE);
  return (
    <>
      <div className="mb-8">
        <h1 className="mb-2 text-2xl font-bold text-gray-800">{translate('title')}</h1>
        <p className="text-sm text-gray-600">{translate('intro')}</p>
      </div>
      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(value.password);
        }}
      >
        {submitError && <FormErrorBanner message={submitError} />}
        <NewPasswordFields
          onChange={setValue}
          serverProblems={serverProblems}
          disabled={submitting}
        />
        <PrimaryButton disabled={submitting || !value.valid}>
          {submitting ? translate('submitting') : translate('submit')}
        </PrimaryButton>
      </form>
    </>
  );
}
