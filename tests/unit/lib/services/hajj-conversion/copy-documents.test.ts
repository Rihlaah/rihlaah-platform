import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #772: the files of a converted registration are copied to the pilgrims, byte for byte (they
// stay encrypted). Safe to run twice; a failure is reported per file and never thrown.

const store = vi.hoisted(() => ({
  pilgrimDocumentUrl: vi.fn(),
  hasPilgrimDocument: vi.fn(),
  copyStoredDocument: vi.fn(),
  insertPilgrimDocument: vi.fn(),
  removeStoredDocument: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/repositories/hajj-conversion-store-repository', () => store);

const { copyHajjDocuments } = await import('@/lib/services/hajj-conversion/copy-documents');

const DRAFT = '11111111-2222-3333-4444-555555555555';

const PASSPORT = {
  person_id: 'person-1',
  pilgrim_id: 'pilgrim-1',
  kind: 'passport' as const,
  source_path: `drafts/hajj/${DRAFT}/main/passport_1.jpg`,
};
const PHOTO = {
  ...PASSPORT,
  kind: 'pasfoto' as const,
  source_path: `drafts/hajj/${DRAFT}/main/pasfoto_1.png`,
};
const NUSUK = {
  ...PASSPORT,
  kind: 'nusuk_confirmation' as const,
  source_path: `drafts/hajj/${DRAFT}/nusuk/bevestiging_1.pdf`,
};
const NAMES = new Map([['person-1', 'Ahmed Ali']]);
const PASSPORT_COPY = `pilgrim-1_hajj_${DRAFT}_main_passport_1.jpg`;

beforeEach(() => {
  vi.resetAllMocks();
  store.pilgrimDocumentUrl.mockImplementation((path: string) => `https://files.test/${path}`);
  store.hasPilgrimDocument.mockResolvedValue(false);
  store.copyStoredDocument.mockResolvedValue('copied');
  store.insertPilgrimDocument.mockResolvedValue(true);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('copyHajjDocuments', () => {
  it('copies each file to the pilgrim and adds it to the documents', async () => {
    const results = await copyHajjDocuments([PASSPORT, PHOTO, NUSUK], NAMES);

    expect(results.map((result) => result.outcome)).toEqual(['copied', 'copied', 'copied']);
    expect(store.copyStoredDocument).toHaveBeenNthCalledWith(
      1,
      PASSPORT.source_path,
      PASSPORT_COPY,
    );
    expect(store.insertPilgrimDocument.mock.calls.map(([row]) => row)).toEqual([
      {
        pilgrimId: 'pilgrim-1',
        name: 'passport_1.jpg',
        type: 'passport',
        url: `https://files.test/${PASSPORT_COPY}`,
      },
      {
        pilgrimId: 'pilgrim-1',
        name: 'Pasfoto Ahmed Ali',
        type: 'pasfoto',
        url: `https://files.test/pilgrim-1_hajj_${DRAFT}_main_pasfoto_1.png`,
      },
      {
        pilgrimId: 'pilgrim-1',
        name: 'Nusuk-bevestiging Ahmed Ali',
        type: 'overig',
        url: `https://files.test/pilgrim-1_hajj_${DRAFT}_nusuk_bevestiging_1.pdf`,
      },
    ]);
  });

  it('answers each file with its traveller', async () => {
    const [result] = await copyHajjDocuments([PASSPORT], NAMES);

    expect(result).toEqual({
      personId: 'person-1',
      pilgrimId: 'pilgrim-1',
      name: 'Ahmed Ali',
      kind: 'passport',
      outcome: 'copied',
    });
  });

  it('does not copy a file the pilgrim already has from that source', async () => {
    store.hasPilgrimDocument.mockResolvedValue(true);

    const [result] = await copyHajjDocuments([PASSPORT], NAMES);

    expect(result.outcome).toBe('present');
    expect(store.hasPilgrimDocument).toHaveBeenCalledWith({
      pilgrimId: 'pilgrim-1',
      url: `https://files.test/${PASSPORT_COPY}`,
    });
    expect(store.copyStoredDocument).not.toHaveBeenCalled();
    expect(store.insertPilgrimDocument).not.toHaveBeenCalled();
  });

  it('adds the document for a copy that is in storage without one', async () => {
    store.copyStoredDocument.mockResolvedValue('exists');

    const [result] = await copyHajjDocuments([PASSPORT], NAMES);

    expect(result.outcome).toBe('copied');
    expect(store.insertPilgrimDocument).toHaveBeenCalledTimes(1);
  });

  it('reports a file that could not be copied and goes on with the next', async () => {
    store.copyStoredDocument.mockResolvedValueOnce('failed').mockResolvedValue('copied');

    const results = await copyHajjDocuments([PASSPORT, PHOTO], NAMES);

    expect(results.map((result) => result.outcome)).toEqual(['failed', 'copied']);
    expect(store.insertPilgrimDocument).toHaveBeenCalledTimes(1);
  });

  it('removes its copy when the document cannot be added', async () => {
    store.insertPilgrimDocument.mockResolvedValue(false);

    const [result] = await copyHajjDocuments([PASSPORT], NAMES);

    expect(result.outcome).toBe('failed');
    expect(store.removeStoredDocument).toHaveBeenCalledWith(PASSPORT_COPY);
  });

  it('leaves a copy it did not make when the document cannot be added', async () => {
    store.copyStoredDocument.mockResolvedValue('exists');
    store.insertPilgrimDocument.mockResolvedValue(false);

    await copyHajjDocuments([PASSPORT], NAMES);

    expect(store.removeStoredDocument).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    store.hasPilgrimDocument.mockRejectedValueOnce(new Error('down'));

    const results = await copyHajjDocuments([PASSPORT, PHOTO], NAMES);

    expect(results.map((result) => result.outcome)).toEqual(['failed', 'copied']);
  });

  it('refuses a source outside the hajj drafts', async () => {
    const [result] = await copyHajjDocuments(
      [{ ...PASSPORT, source_path: 'pilgrim-9_passport.jpg' }],
      NAMES,
    );

    expect(result.outcome).toBe('failed');
    expect(store.copyStoredDocument).not.toHaveBeenCalled();
  });
});
