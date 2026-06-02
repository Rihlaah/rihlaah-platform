'use client';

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
      className="flex w-full overflow-hidden rounded-lg border"
      style={borderColor ? { borderColor } : undefined}
    >
      <select
        aria-label="Landcode"
        value={selectedCode}
        onChange={(event) => onCountryChange(event.target.value)}
        className="appearance-none bg-gray-50 px-3 py-2 text-base focus:outline-none"
      >
        {COUNTRY_CODES.map((country) => (
          <option key={country.code} value={country.code}>
            {country.flag} {country.dialCode} — {country.name}
          </option>
        ))}
      </select>
      <span className="flex shrink-0 items-center bg-gray-50 px-3 text-base text-gray-700">
        {selectedCountry?.dialCode ?? ''}
      </span>
      <input
        id={inputId}
        type="tel"
        value={phone}
        onChange={(event) => onPhoneChange(event.target.value)}
        className="w-full px-3 py-2 focus:outline-none"
        required={required}
        aria-label={ariaLabel ?? 'Mobiel'}
      />
    </div>
  );
}
