export interface CountryCode {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
}

export const DEFAULT_COUNTRY_CODE = 'NL';

export const COUNTRY_CODES: CountryCode[] = [
  { code: 'NL', name: 'Nederland', dialCode: '+31', flag: '🇳🇱' },
  { code: 'BE', name: 'België', dialCode: '+32', flag: '🇧🇪' },
  { code: 'DE', name: 'Duitsland', dialCode: '+49', flag: '🇩🇪' },
  { code: 'FR', name: 'Frankrijk', dialCode: '+33', flag: '🇫🇷' },
  { code: 'GB', name: 'Verenigd Koninkrijk', dialCode: '+44', flag: '🇬🇧' },
  { code: 'LU', name: 'Luxemburg', dialCode: '+352', flag: '🇱🇺' },
  { code: 'MA', name: 'Marokko', dialCode: '+212', flag: '🇲🇦' },
  { code: 'TR', name: 'Turkije', dialCode: '+90', flag: '🇹🇷' },
  { code: 'SR', name: 'Suriname', dialCode: '+597', flag: '🇸🇷' },
  { code: 'ID', name: 'Indonesië', dialCode: '+62', flag: '🇮🇩' },
  { code: 'DZ', name: 'Algerije', dialCode: '+213', flag: '🇩🇿' },
  { code: 'EG', name: 'Egypte', dialCode: '+20', flag: '🇪🇬' },
  { code: 'TN', name: 'Tunesië', dialCode: '+216', flag: '🇹🇳' },
  { code: 'SA', name: 'Saudi-Arabië', dialCode: '+966', flag: '🇸🇦' },
  { code: 'AE', name: 'Verenigde Arabische Emiraten', dialCode: '+971', flag: '🇦🇪' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦' },
  { code: 'KW', name: 'Koeweit', dialCode: '+965', flag: '🇰🇼' },
  { code: 'BH', name: 'Bahrein', dialCode: '+973', flag: '🇧🇭' },
  { code: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲' },
  { code: 'JO', name: 'Jordanië', dialCode: '+962', flag: '🇯🇴' },
  { code: 'LB', name: 'Libanon', dialCode: '+961', flag: '🇱🇧' },
  { code: 'SY', name: 'Syrië', dialCode: '+963', flag: '🇸🇾' },
  { code: 'IQ', name: 'Irak', dialCode: '+964', flag: '🇮🇶' },
  { code: 'IR', name: 'Iran', dialCode: '+98', flag: '🇮🇷' },
  { code: 'YE', name: 'Jemen', dialCode: '+967', flag: '🇾🇪' },
  { code: 'PS', name: 'Palestina', dialCode: '+970', flag: '🇵🇸' },
  { code: 'PK', name: 'Pakistan', dialCode: '+92', flag: '🇵🇰' },
  { code: 'BD', name: 'Bangladesh', dialCode: '+880', flag: '🇧🇩' },
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳' },
  { code: 'MY', name: 'Maleisië', dialCode: '+60', flag: '🇲🇾' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬' },
  { code: 'AF', name: 'Afghanistan', dialCode: '+93', flag: '🇦🇫' },
  { code: 'AL', name: 'Albanië', dialCode: '+355', flag: '🇦🇱' },
  { code: 'AT', name: 'Oostenrijk', dialCode: '+43', flag: '🇦🇹' },
  { code: 'AU', name: 'Australië', dialCode: '+61', flag: '🇦🇺' },
  { code: 'BA', name: 'Bosnië en Herzegovina', dialCode: '+387', flag: '🇧🇦' },
  { code: 'BG', name: 'Bulgarije', dialCode: '+359', flag: '🇧🇬' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦' },
  { code: 'CH', name: 'Zwitserland', dialCode: '+41', flag: '🇨🇭' },
  { code: 'CN', name: 'China', dialCode: '+86', flag: '🇨🇳' },
  { code: 'CZ', name: 'Tsjechië', dialCode: '+420', flag: '🇨🇿' },
  { code: 'DK', name: 'Denemarken', dialCode: '+45', flag: '🇩🇰' },
  { code: 'ES', name: 'Spanje', dialCode: '+34', flag: '🇪🇸' },
  { code: 'FI', name: 'Finland', dialCode: '+358', flag: '🇫🇮' },
  { code: 'GR', name: 'Griekenland', dialCode: '+30', flag: '🇬🇷' },
  { code: 'HR', name: 'Kroatië', dialCode: '+385', flag: '🇭🇷' },
  { code: 'HU', name: 'Hongarije', dialCode: '+36', flag: '🇭🇺' },
  { code: 'IE', name: 'Ierland', dialCode: '+353', flag: '🇮🇪' },
  { code: 'IT', name: 'Italië', dialCode: '+39', flag: '🇮🇹' },
  { code: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵' },
  { code: 'KE', name: 'Kenya', dialCode: '+254', flag: '🇰🇪' },
  { code: 'MK', name: 'Noord-Macedonië', dialCode: '+389', flag: '🇲🇰' },
  { code: 'MX', name: 'Mexico', dialCode: '+52', flag: '🇲🇽' },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', flag: '🇳🇬' },
  { code: 'NO', name: 'Noorwegen', dialCode: '+47', flag: '🇳🇴' },
  { code: 'NZ', name: 'Nieuw-Zeeland', dialCode: '+64', flag: '🇳🇿' },
  { code: 'PL', name: 'Polen', dialCode: '+48', flag: '🇵🇱' },
  { code: 'PT', name: 'Portugal', dialCode: '+351', flag: '🇵🇹' },
  { code: 'RO', name: 'Roemenië', dialCode: '+40', flag: '🇷🇴' },
  { code: 'RS', name: 'Servië', dialCode: '+381', flag: '🇷🇸' },
  { code: 'RU', name: 'Rusland', dialCode: '+7', flag: '🇷🇺' },
  { code: 'SE', name: 'Zweden', dialCode: '+46', flag: '🇸🇪' },
  { code: 'SI', name: 'Slovenië', dialCode: '+386', flag: '🇸🇮' },
  { code: 'SK', name: 'Slowakije', dialCode: '+421', flag: '🇸🇰' },
  { code: 'SN', name: 'Senegal', dialCode: '+221', flag: '🇸🇳' },
  { code: 'SO', name: 'Somalië', dialCode: '+252', flag: '🇸🇴' },
  { code: 'TH', name: 'Thailand', dialCode: '+66', flag: '🇹🇭' },
  { code: 'UA', name: 'Oekraïne', dialCode: '+380', flag: '🇺🇦' },
  { code: 'US', name: 'Verenigde Staten', dialCode: '+1', flag: '🇺🇸' },
  { code: 'XK', name: 'Kosovo', dialCode: '+383', flag: '🇽🇰' },
  { code: 'ZA', name: 'Zuid-Afrika', dialCode: '+27', flag: '🇿🇦' },
];

const COUNTRY_CODE_MAP: Record<string, CountryCode> = COUNTRY_CODES.reduce(
  (acc, country) => {
    acc[country.code] = country;
    return acc;
  },
  {} as Record<string, CountryCode>,
);

export function findCountryByCode(code: string | null | undefined): CountryCode | undefined {
  if (!code) {
    return undefined;
  }
  return COUNTRY_CODE_MAP[code.toUpperCase()];
}

export function getDialCode(code: string | null | undefined): string | null {
  return findCountryByCode(code)?.dialCode ?? null;
}

// Strip the national trunk-prefix '0' from a mobile number so it can be
// combined with the country's dial code into an E.164 string (the form
// WhatsApp expects, e.g. NL: '0612345678' + 'NL' → '+31612345678').
export function formatMobileE164(
  countryCode: string | null | undefined,
  mobile: string | null | undefined,
): string | null {
  if (!mobile) {
    return null;
  }
  const country = findCountryByCode(countryCode || DEFAULT_COUNTRY_CODE);
  if (!country) {
    return null;
  }
  const digitsOnly = mobile.replace(/\D/g, '');
  if (!digitsOnly) {
    return null;
  }
  const withoutTrunk = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
  return `${country.dialCode}${withoutTrunk}`;
}
