'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';
import { useAppLocale } from '@/hooks/useAppLocale';

import StandardModal from './StandardModal';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

interface MakeIndependentModalProps {
  isOpen: boolean;
  onClose: () => void;
  pilgrimName: string;
  mainBookerName: string | null;
  onSave: (input: {
    email: string;
    mobile: string;
    countryCode: string;
  }) => Promise<{ success: boolean; message: string }>;
}

const EMPTY_FORM = {
  email: '',
  mobile: '',
  countryCode: DEFAULT_COUNTRY_CODE,
};

type IndependentFormData = typeof EMPTY_FORM;

interface ExplanationNames {
  pilgrimName: string;
  mainBookerName: string | null;
}

// Names are data: they keep their own direction inside an Arabic sentence.
function buildExplanation(
  names: ExplanationNames,
  translate: Translate,
  locale: EnabledLocale,
): string {
  const pilgrimName = isolateLeftToRight(names.pilgrimName, locale);
  if (!names.mainBookerName) {
    return translate('explanationWithoutBooker', { pilgrimName });
  }
  const mainBookerName = isolateLeftToRight(names.mainBookerName, locale);
  return translate('explanationWithBooker', { pilgrimName, mainBookerName });
}

function validateForm(formData: IndependentFormData, translate: Translate): string | null {
  if (!formData.email || !formData.email.includes('@')) {
    return translate('emailRequired');
  }
  if (!formData.mobile) {
    return translate('mobileRequired');
  }
  return null;
}

function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const translate = useTranslations('pilgrims.makeIndependentModal');
  return (
    <div>
      <label
        htmlFor="make-independent-email"
        className="mb-2 block text-base font-bold text-gray-800"
      >
        {translate('email')}
      </label>
      <input
        id="make-independent-email"
        type="email"
        dir="ltr"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border-2 border-yellow-400 px-4 py-3 text-gray-800 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      />
    </div>
  );
}

function MobileField({
  phone,
  countryCode,
  onPhoneChange,
  onCountryChange,
}: {
  phone: string;
  countryCode: string;
  onPhoneChange: (value: string) => void;
  onCountryChange: (value: string) => void;
}) {
  const translate = useTranslations('pilgrims.makeIndependentModal');
  return (
    <div>
      <label
        htmlFor="make-independent-mobile"
        className="mb-2 block text-base font-bold text-gray-800"
      >
        {translate('mobile')}
      </label>
      <MobileWithCountryField
        inputId="make-independent-mobile"
        countryCode={countryCode}
        phone={phone}
        onCountryChange={onCountryChange}
        onPhoneChange={onPhoneChange}
        required
        ariaLabel={translate('mobile')}
      />
    </div>
  );
}

function ErrorText({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <p role="alert" className="text-sm text-red-600">
      {message}
    </p>
  );
}

function ModalActionButtons({
  isBusy,
  onCancel,
  onSave,
}: {
  isBusy: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  const translateCommon = useTranslations('common');
  return (
    <div className="flex justify-end gap-4 pt-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translateCommon('actions.cancel')}
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isBusy}
        className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isBusy ? translateCommon('status.busy') : translateCommon('actions.save')}
      </button>
    </div>
  );
}

type SaveIndependentCallback = MakeIndependentModalProps['onSave'];

function useMakeIndependentForm(onSave: SaveIndependentCallback, onClose: () => void) {
  const translate = useTranslations('pilgrims.makeIndependentModal');
  const [formData, setFormData] = useState<IndependentFormData>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setError(null);
  };

  const handleCancel = () => {
    resetForm();
    onClose();
  };

  const handleSave = async () => {
    const validationError = validateForm(formData, translate);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const result = await onSave({
        email: formData.email,
        mobile: formData.mobile,
        countryCode: formData.countryCode,
      });
      if (result.success) {
        resetForm();
        onClose();
      } else {
        setError(result.message);
      }
    } finally {
      setSaving(false);
    }
  };

  return { formData, setFormData, saving, error, handleCancel, handleSave };
}

export default function MakeIndependentModal({
  isOpen,
  onClose,
  pilgrimName,
  mainBookerName,
  onSave,
}: MakeIndependentModalProps) {
  const translate = useTranslations('pilgrims.makeIndependentModal');
  const locale = useAppLocale();
  const { formData, setFormData, saving, error, handleCancel, handleSave } = useMakeIndependentForm(
    onSave,
    onClose,
  );

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('title')}
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <p className="text-gray-700" data-ph-mask>
          {buildExplanation({ pilgrimName, mainBookerName }, translate, locale)}
        </p>
        <EmailField
          value={formData.email}
          onChange={(value) => setFormData({ ...formData, email: value })}
        />
        <MobileField
          phone={formData.mobile}
          countryCode={formData.countryCode}
          onPhoneChange={(value) => setFormData({ ...formData, mobile: value })}
          onCountryChange={(value) => setFormData({ ...formData, countryCode: value })}
        />
        <ErrorText message={error} />
        <ModalActionButtons
          isBusy={saving}
          onCancel={handleCancel}
          onSave={() => void handleSave()}
        />
      </div>
    </StandardModal>
  );
}
