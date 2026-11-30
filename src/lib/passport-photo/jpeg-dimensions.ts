// Reads the pixel size of a JPEG from its start-of-frame segment, without
// decoding it. Pure, so the server can check an upload cheaply.

export interface ImageDimensions {
  width: number;
  height: number;
}

const MARKER_PREFIX = 0xff;
const START_OF_IMAGE = 0xd8;
const FIRST_FRAME_MARKER = 0xc0;
const LAST_FRAME_MARKER = 0xcf;
// C4 (DHT), C8 (JPG) and CC (DAC) share the SOF range but carry no frame size.
/* eslint-disable no-magic-numbers -- JPEG marker codes */
const NON_FRAME_MARKERS = new Set([0xc4, 0xc8, 0xcc]);
// Markers without a length field: TEM, RST0-7, SOI, EOI.
const STANDALONE_MARKERS = new Set([
  0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9,
]);
/* eslint-enable no-magic-numbers */
const SEGMENT_LENGTH_BYTES = 2;
const FRAME_HEIGHT_OFFSET = 3;
const FRAME_WIDTH_OFFSET = 5;
const FRAME_HEADER_BYTES = 7;
const MIN_JPEG_BYTES = 4;
const BITS_PER_BYTE = 8;

function readUint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << BITS_PER_BYTE) | bytes[offset + 1];
}

function isFrameMarker(marker: number): boolean {
  return (
    marker >= FIRST_FRAME_MARKER && marker <= LAST_FRAME_MARKER && !NON_FRAME_MARKERS.has(marker)
  );
}

function frameDimensionsAt(bytes: Uint8Array, segmentStart: number): ImageDimensions | null {
  if (segmentStart + FRAME_HEADER_BYTES > bytes.length) {
    return null;
  }
  return {
    height: readUint16(bytes, segmentStart + FRAME_HEIGHT_OFFSET),
    width: readUint16(bytes, segmentStart + FRAME_WIDTH_OFFSET),
  };
}

function skipFillBytes(bytes: Uint8Array, offset: number): number {
  let cursor = offset;
  while (cursor < bytes.length && bytes[cursor] === MARKER_PREFIX) {
    cursor++;
  }
  return cursor;
}

function startsAsJpeg(bytes: Uint8Array): boolean {
  return (
    bytes.length >= MIN_JPEG_BYTES && bytes[0] === MARKER_PREFIX && bytes[1] === START_OF_IMAGE
  );
}

/** Offset of the next segment, a frame result, or null when the bytes are broken. */
function stepSegment(bytes: Uint8Array, offset: number): number | ImageDimensions | null {
  if (bytes[offset] !== MARKER_PREFIX) {
    return null;
  }
  const markerOffset = skipFillBytes(bytes, offset);
  const marker = bytes[markerOffset];
  const segmentStart = markerOffset + 1;
  if (STANDALONE_MARKERS.has(marker)) {
    return segmentStart;
  }
  if (isFrameMarker(marker)) {
    return frameDimensionsAt(bytes, segmentStart);
  }
  if (segmentStart + SEGMENT_LENGTH_BYTES > bytes.length) {
    return null;
  }
  return segmentStart + readUint16(bytes, segmentStart);
}

/** Width and height of a JPEG, or null when the bytes are not a readable JPEG. */
export function readJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (!startsAsJpeg(bytes)) {
    return null;
  }
  let offset = 2;
  while (offset < bytes.length) {
    const step = stepSegment(bytes, offset);
    if (step === null || typeof step === 'object') {
      return step;
    }
    offset = step;
  }
  return null;
}
