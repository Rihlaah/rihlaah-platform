'use client';

import { useState } from 'react';

import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import MobileWithCountryField from '@/components/forms/MobileWithCountryField';

import StandardModal from './StandardModal';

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

function buildExplanation(pilgrimName: string, mainBookerName: string | null): string {
  const bookerPhrase = mainBookerName ? `van ${mainBookerName}` : 'van de hoofdboeker';
  return `${pilgrimName} krijgt een eigen account en ontvangt een activatiemail. De pelgrim is daarna niet meer zichtbaar in de app ${bookerPhrase}.`;
}

function validateForm(formData: IndependentFormData): string | null {
  if (!formData.email || !formData.email.includes('@')) {
    return 'Vul een e-mailadres in.';
  }
  if (!formData.mobile) {
    return 'Vul een mobiel nummer in.';
  }
  return null;
}

function EmailField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label
        htmlFor="make-independent-email"
        className="mb-2 block text-base font-bold text-gray-800"
      >
        E-mailadres
      </label>
      <input
        id="make-independent-email"
        type="email"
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
  return (
    <div>
      <label
        htmlFor="make-independent-mobile"
        className="mb-2 block text-base font-bold text-gray-800"
      >
        Mobiel
      </label>
      <MobileWithCountryField
        inputId="make-independent-mobile"
        countryCode={countryCode}
        phone={phone}
        onCountryChange={onCountryChange}
        onPhoneChange={onPhoneChange}
        required
        ariaLabel="Mobiel"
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
  return (
    <div className="flex justify-end space-x-4 pt-4">
      <button
        type="button"
        onClick={onCancel}
        disabled={isBusy}
        className="rounded-lg border-2 border-yellow-400 bg-white px-6 py-3 font-bold text-yellow-400 transition-colors hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Annuleren
      </button>
      <button
        type="button"
        onClick={onSave}
        disabled={isBusy}
        className="rounded-lg bg-yellow-400 px-6 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isBusy ? 'Bezig...' : 'Opslaan'}
      </button>
    </div>
  );
}

type SaveIndependentCallback = MakeIndependentModalProps['onSave'];

function useMakeIndependentForm(onSave: SaveIndependentCallback, onClose: () => void) {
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
    const validationError = validateForm(formData);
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
  const { formData, setFormData, saving, error, handleCancel, handleSave } = useMakeIndependentForm(
    onSave,
    onClose,
  );

  return (
    <StandardModal
      isOpen={isOpen}
      title="Pelgrim onafhankelijk maken"
      onClose={handleCancel}
      showCloseButton={false}
      maxWidth="custom"
    >
      <div className="space-y-6">
        <p className="text-gray-700">{buildExplanation(pilgrimName, mainBookerName)}</p>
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
