interface RawMainBooker {
  voornaam?: string;
  first_name?: string;
  achternaam?: string;
  last_name?: string;
  geboortedatum?: string;
  birthdate?: string;
  gender?: string;
  aanhef?: string;
  emailadres?: string;
  email?: string;
  telefoon?: string;
  phone?: string;
  adres?: string;
  address?: string;
  postcode?: string;
  plaats?: string;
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
  postcode: string | null;
  city: string | null;
  country: string | null;
}

function resolveGender(booker: RawMainBooker): string {
  if (booker.gender) {
    return booker.gender;
  }
  if (booker.aanhef === 'heer') {
    return 'man';
  }
  if (booker.aanhef === 'mevrouw') {
    return 'vrouw';
  }
  return 'unknown';
}

function resolveField(dutch: string | undefined, english: string | undefined): string {
  return dutch || english || '';
}

function resolveOptionalField(
  dutch: string | undefined,
  english: string | undefined,
): string | null {
  return dutch || english || null;
}

export function transformMainBooker(raw: RawMainBooker): TransformedMainBooker {
  return {
    first_name: resolveField(raw.voornaam, raw.first_name),
    last_name: resolveField(raw.achternaam, raw.last_name),
    birthdate: resolveOptionalField(raw.geboortedatum, raw.birthdate),
    gender: resolveGender(raw),
    email: resolveField(raw.emailadres, raw.email),
    phone: resolveOptionalField(raw.telefoon, raw.phone),
    address: resolveOptionalField(raw.adres, raw.address),
    postcode: raw.postcode || null,
    city: resolveOptionalField(raw.plaats, raw.city),
    country: resolveOptionalField(raw.land, raw.country),
  };
}

export function isMainBookerValid(booker: TransformedMainBooker): boolean {
  return Boolean(booker.first_name && booker.last_name && booker.email && booker.gender);
}
