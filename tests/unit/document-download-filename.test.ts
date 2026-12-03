import { describe, expect, it } from 'vitest';

import { resolveDownloadFilename } from '@/lib/utils/document-download-filename';

const PDF = 'application/pdf';

describe('resolveDownloadFilename', () => {
  it('keeps a name whose extension matches the MIME type', () => {
    expect(resolveDownloadFilename('paspoort.pdf', PDF)).toBe('paspoort.pdf');
  });

  it('compares extensions case-insensitively', () => {
    expect(resolveDownloadFilename('Paspoort.PDF', PDF)).toBe('Paspoort.PDF');
  });

  it('treats jpg and jpeg as the same type', () => {
    expect(resolveDownloadFilename('foto.jpeg', 'image/jpeg')).toBe('foto.jpeg');
    expect(resolveDownloadFilename('foto.jpg', 'image/jpeg')).toBe('foto.jpg');
  });

  it('treats heic and heif as the same type', () => {
    expect(resolveDownloadFilename('foto.heif', 'image/heic')).toBe('foto.heif');
    expect(resolveDownloadFilename('foto.heic', 'image/heif')).toBe('foto.heic');
  });

  it('replaces a known extension that contradicts the MIME type', () => {
    expect(resolveDownloadFilename('paspoort.jpg', PDF)).toBe('paspoort.pdf');
  });

  it('appends the extension when the name has none', () => {
    expect(resolveDownloadFilename('Paspoort', PDF)).toBe('Paspoort.pdf');
  });

  it('appends when the trailing part is not a known document extension', () => {
    expect(resolveDownloadFilename('Paspoort v1.2', PDF)).toBe('Paspoort v1.2.pdf');
  });

  it('ignores MIME type parameters and casing', () => {
    expect(resolveDownloadFilename('scan', 'Image/PNG; charset=binary')).toBe('scan.png');
  });

  it('maps office document types', () => {
    expect(resolveDownloadFilename('brief', 'application/msword')).toBe('brief.doc');
    expect(
      resolveDownloadFilename(
        'lijst',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      ),
    ).toBe('lijst.xlsx');
  });

  it.each(['application/octet-stream', '', 'text/x-unknown'])(
    'leaves the name alone for MIME type "%s"',
    (mimeType) => {
      expect(resolveDownloadFilename('paspoort.jpg', mimeType)).toBe('paspoort.jpg');
      expect(resolveDownloadFilename('Paspoort', mimeType)).toBe('Paspoort');
    },
  );
});
