'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { toast } from 'sonner';

import {
  ENABLED_LOCALES,
  type EnabledLocale,
  isEnabledLocale,
  nativeNameOf,
} from '@/lib/i18n/locale-registry';
import { AccountForm, AccountSection } from '@/components/auth/AccountSection';
import { SuccessToast } from '@/components/ui/SuccessToast';
import { useUpdateOrganization } from '@/hooks/queries/useOrganizations';

// Card #703: the organisation's default language. It is used for e-mails and
// default public pages when the recipient's own language is unknown. Saved
// through the normal organisation update (organizationService.update).

const COLUMN_DEFAULT: EnabledLocale = 'nl';
const SAVED_TOAST_DURATION_MS = 3000;

interface OrganizationLanguageSectionProps {
  organizationId: string;
  defaultLocale: string | null | undefined;
}

function toEnabledOrColumnDefault(value: string | null | undefined): EnabledLocale {
  return isEnabledLocale(value) ? value : COLUMN_DEFAULT;
}

interface DefaultLanguageSelectProps {
  label: string;
  value: EnabledLocale;
  onChange: (locale: EnabledLocale) => void;
}

function DefaultLanguageSelect({ label, value, onChange }: DefaultLanguageSelectProps) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(toEnabledOrColumnDefault(event.target.value))}
        className="rounded-md border border-gray-300 px-3 py-2 text-base text-gray-900"
      >
        {ENABLED_LOCALES.map((code) => (
          <option key={code} value={code} lang={code}>
            {nativeNameOf(code)}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function OrganizationLanguageSection({
  organizationId,
  defaultLocale,
}: OrganizationLanguageSectionProps) {
  const translate = useTranslations('organization.defaultLanguage');
  const updateOrganization = useUpdateOrganization();
  const [choice, setChoice] = useState(toEnabledOrColumnDefault(defaultLocale));
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    try {
      await updateOrganization.mutateAsync({ organizationId, formData: { defaultLocale: choice } });
      toast.custom(() => <SuccessToast message={translate('saved')} />, {
        duration: SAVED_TOAST_DURATION_MS,
      });
    } catch {
      setError(translate('saveFailed'));
    }
  };

  return (
    <AccountSection
      id="organization-language-heading"
      title={translate('title')}
      description={translate('description')}
    >
      <AccountForm
        onSubmit={() => void save()}
        error={error}
        submitLabel={translate('save')}
        busyLabel={translate('saving')}
        busy={updateOrganization.isPending}
        canSubmit
      >
        <DefaultLanguageSelect label={translate('label')} value={choice} onChange={setChoice} />
      </AccountForm>
    </AccountSection>
  );
}
