import { useTranslations } from 'next-intl';

// Card #703: the label shown for a stored guide value. The stored value (what
// is saved and compared) never changes; an unknown value is shown as it is.

const LANGUAGE_KEYS: Record<string, string> = {
  Nederlands: 'languages.dutch',
  'Arabisch (darija)': 'languages.arabicDarija',
  'Arabisch(فصحى)': 'languages.arabicFusha',
  Engels: 'languages.english',
};

const RELATION_KEYS: Record<string, string> = {
  Partner: 'relations.partner',
  Ouder: 'relations.parent',
  Kind: 'relations.child',
  'Broer/Zus': 'relations.sibling',
  'Vriend/Vriendin': 'relations.friend',
  Anders: 'relations.other',
};

const VISA_KEYS: Record<string, string> = {
  Valid: 'visaStored.valid',
  Expired: 'visaStored.expired',
  Requested: 'visaStored.requested',
  'To request': 'visaStored.toRequest',
};

const GENDER_KEYS: Record<string, string> = {
  male: 'gender.male',
  female: 'gender.female',
};

export function useGuideOptionLabels() {
  const options = useTranslations('trips.guides.options');
  const labelFor = (keys: Record<string, string>, value: string): string =>
    keys[value] ? options(keys[value]) : value;
  return {
    language: (value: string) => labelFor(LANGUAGE_KEYS, value),
    relation: (value: string) => labelFor(RELATION_KEYS, value),
    visaStatus: (value: string) => labelFor(VISA_KEYS, value),
    gender: (value: string | undefined | null) => (value ? labelFor(GENDER_KEYS, value) : '-'),
  };
}
