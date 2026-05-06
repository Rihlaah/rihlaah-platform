interface RawMainBooker {
  first_name?: string;
  last_name?: string;
  date_of_birth?: string;
  birthdate?: string;
  gender?: string;
  aanhef?: string;
  emailadres?: string;
  email?: string;
  phone?: string;
  address?: string;
  postal_code?: string;
  city?: string;
  land?: string;
  country?: string;
}

export interface TransformedMainBooker {
  first_name: string;
  last_name: string;
  birthdate: string | null;
  gender: string;
  email: string;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
}

function resolveGender(booker: RawMainBooker): string {
  if (booker.gender) {
    return booker.gender;
  }
  if (booker.aanhef === 'heer') {
    return 'male';
  }
  if (booker.aanhef === 'mevrouw') {
    return 'female';
  }
  return 'unknown';
}

function firstNonEmpty(...values: (string | undefined)[]): string {
  return values.find((value) => value) ?? '';
}

function firstNonEmptyOrNull(...values: (string | undefined)[]): string | null {
  return values.find((value) => value) ?? null;
}

export function transformMainBooker(raw: RawMainBooker): TransformedMainBooker {
  return {
    first_name: firstNonEmpty(raw.first_name),
    last_name: firstNonEmpty(raw.last_name),
    birthdate: firstNonEmptyOrNull(raw.date_of_birth, raw.birthdate),
    gender: resolveGender(raw),
    email: firstNonEmpty(raw.emailadres, raw.email),
    phone: firstNonEmptyOrNull(raw.phone),
    address: firstNonEmptyOrNull(raw.address),
    postal_code: firstNonEmptyOrNull(raw.postal_code),
    city: firstNonEmptyOrNull(raw.city),
    country: firstNonEmptyOrNull(raw.land, raw.country),
  };
}

export function isMainBookerValid(booker: TransformedMainBooker): boolean {
  return Boolean(booker.first_name && booker.last_name && booker.email && booker.gender);
}
