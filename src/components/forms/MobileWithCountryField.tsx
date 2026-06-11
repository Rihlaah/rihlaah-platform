'use client';

import { ChevronDown } from 'lucide-react';

import {
  COUNTRY_CODES,
  DEFAULT_COUNTRY_CODE,
  findCountryByCode,
} from '@/lib/constants/country-codes';

interface MobileWithCountryFieldProps {
  countryCode: string | null;
  phone: string;
  onCountryChange: (code: string) => void;
  onPhoneChange: (phone: string) => void;
  borderColor?: string;
  required?: boolean;
  inputId?: string;
  ariaLabel?: string;
}

export default function MobileWithCountryField({
  countryCode,
  phone,
  onCountryChange,
  onPhoneChange,
  borderColor,
  required,
  inputId,
  ariaLabel,
}: MobileWithCountryFieldProps) {
  const selectedCode = (countryCode || DEFAULT_COUNTRY_CODE).toUpperCase();
  const selectedCountry = findCountryByCode(selectedCode);

  return (
    <div
      className="flex w-full items-stretch overflow-hidden rounded-lg border bg-white"
      style={borderColor ? { borderColor } : undefined}
    >
      <div className="relative flex shrink-0 items-center gap-1 bg-gray-50 pr-2 pl-3 text-base text-gray-700">
        <span aria-hidden>{selectedCountry?.flag ?? ''}</span>
        <span aria-hidden>{selectedCountry?.dialCode ?? ''}</span>
        <ChevronDown aria-hidden className="h-4 w-4 text-gray-500" />
        <select
          aria-label="Landcode"
          value={selectedCode}
          onChange={(event) => onCountryChange(event.target.value)}
          className="absolute inset-0 cursor-pointer appearance-none opacity-0"
        >
          {COUNTRY_CODES.map((country) => (
            <option key={country.code} value={country.code}>
              {country.flag} {country.dialCode} — {country.name}
            </option>
          ))}
        </select>
      </div>
      <input
        id={inputId}
        type="tel"
        value={phone}
        onChange={(event) => onPhoneChange(event.target.value)}
        className="min-w-0 flex-1 px-3 py-2 focus:outline-none"
        required={required}
        aria-label={ariaLabel ?? 'Mobiel'}
      />
    </div>
  );
}
