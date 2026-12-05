/* eslint-disable no-magic-numbers -- byte-level fixtures */
// Synthetic image headers for the validator tests: enough bytes for the magic number and the size.

function uint32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function padTo(bytes: number[], totalBytes: number): Uint8Array {
  const result = new Uint8Array(Math.max(totalBytes, bytes.length));
  result.set(bytes);
  return result;
}

export function fakePng(width: number, height: number, totalBytes = 0): Uint8Array {
  const header = [
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    0,
    0,
    0,
    13,
    0x49,
    0x48,
    0x44,
    0x52,
    ...uint32(width),
    ...uint32(height),
    8,
    6,
    0,
    0,
    0,
  ];
  return padTo(header, totalBytes);
}

export function fakeJpeg(width: number, height: number, totalBytes = 0): Uint8Array {
  const header = [
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    8,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    3,
    1,
    0x22,
    0,
    2,
    0x11,
    0,
  ];
  return padTo(header, totalBytes);
}

export function fakePdf(): Uint8Array {
  return new TextEncoder().encode('%PDF-1.7\n1 0 obj\n');
}
