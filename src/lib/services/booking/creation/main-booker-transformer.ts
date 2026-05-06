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

export function transformMainBooker(raw: RawMainBooker): TransformedMainBooker {
  return {
    first_name: raw.first_name || '',
    last_name: raw.last_name || '',
    birthdate: raw.date_of_birth || raw.birthdate || null,
    gender: resolveGender(raw),
    email: raw.emailadres || raw.email || '',
    phone: raw.phone || null,
    address: raw.address || null,
    postal_code: raw.postal_code || null,
    city: raw.city || null,
    country: raw.land || raw.country || null,
  };
}

export function isMainBookerValid(booker: TransformedMainBooker): boolean {
  return Boolean(booker.first_name && booker.last_name && booker.email && booker.gender);
}
