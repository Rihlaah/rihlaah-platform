// Reads the pixel size of a PNG from its IHDR chunk, without decoding it. Pure, like jpeg-dimensions.

/* eslint-disable no-magic-numbers -- PNG signature bytes and big-endian shifts */

import type { ImageDimensions } from './jpeg-dimensions';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR_TYPE = [0x49, 0x48, 0x44, 0x52];
const SIGNATURE_BYTES = 8;
const CHUNK_TYPE_OFFSET = 12;
const WIDTH_OFFSET = 16;
const HEIGHT_OFFSET = 20;
const MIN_PNG_BYTES = 24;

function matchesAt(bytes: Uint8Array, offset: number, expected: number[]): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
  );
}

/** True when the bytes start with the PNG signature. */
export function startsAsPng(bytes: Uint8Array): boolean {
  return bytes.length >= SIGNATURE_BYTES && matchesAt(bytes, 0, PNG_SIGNATURE);
}

/** Width and height of a PNG, or null when the bytes are not a readable PNG. */
export function readPngDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (
    bytes.length < MIN_PNG_BYTES ||
    !startsAsPng(bytes) ||
    !matchesAt(bytes, CHUNK_TYPE_OFFSET, IHDR_TYPE)
  ) {
    return null;
  }
  const width = readUint32(bytes, WIDTH_OFFSET);
  const height = readUint32(bytes, HEIGHT_OFFSET);
  return width > 0 && height > 0 ? { width, height } : null;
}
