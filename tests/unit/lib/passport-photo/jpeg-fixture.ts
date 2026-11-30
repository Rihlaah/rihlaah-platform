/* eslint-disable no-magic-numbers -- literal pixel sizes, byte sizes and JPEG bytes are the test fixtures */
// Synthetic JPEG bytes for the passport photo tests: SOI, a JFIF APP0 segment
// and a SOF0 frame header with the requested size, padded with zeros.
export function syntheticJpeg(
  width: number,
  height: number,
  totalBytes: number,
): Uint8Array<ArrayBuffer> {
  const head = [
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
  ];
  const bytes = new Uint8Array(Math.max(totalBytes, head.length));
  bytes.set(head);
  return bytes;
}

export const KB = 1024;
