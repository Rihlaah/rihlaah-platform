// What a copy of a passport may be, on our own passport-update page and in the site API.

const MAX_MEGABYTES = 10;
const BYTES_PER_KILOBYTE = 1024;
const MAX_BYTES = MAX_MEGABYTES * BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;

const ALLOWED_TYPES: readonly string[] = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export function hasPassportCopySize(file: File): boolean {
  return file.size > 0 && file.size <= MAX_BYTES;
}

export function hasPassportCopyType(file: File): boolean {
  return ALLOWED_TYPES.includes(file.type);
}
