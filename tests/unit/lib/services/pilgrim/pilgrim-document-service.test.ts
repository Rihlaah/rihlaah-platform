import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ── Admin client fake ────────────────────────────────────────────────────────
// deletePilgrimDocument() reads the record from `pilgrim_documents`, removes
// the storage object, then deletes the DB row. We fake both surfaces.

interface DocumentRow {
  id: string;
  document_url: string | null;
}

let documents: DocumentRow[] = [];
const removeMock = vi.fn(async (_paths: string[]) => ({ error: null }));
const deleteEqMock = vi.fn((column: 'id', value: string) => {
  documents = documents.filter((doc) => doc[column] !== value);
  return Promise.resolve({ error: null });
});

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => {
      if (table !== 'pilgrim_documents') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: (_column: string, value: string) => ({
            single: async () => {
              const found = documents.find((doc) => doc.id === value);
              if (!found) {
                return { data: null, error: { code: 'PGRST116', message: 'no row' } };
              }
              return { data: found, error: null };
            },
          }),
        }),
        delete: () => ({ eq: deleteEqMock }),
      };
    },
    storage: {
      from: (_bucket: string) => ({ remove: removeMock }),
    },
  }),
}));

beforeEach(() => {
  documents = [
    {
      id: 'doc-1',
      document_url:
        'https://x.supabase.co/storage/v1/object/public/pilgrim-documents/test-pilgrim/file.pdf',
    },
  ];
  removeMock.mockClear();
  deleteEqMock.mockClear();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-PROFILE-03: deletePilgrimDocument', () => {
  it('removes the storage object before deleting the DB record', async () => {
    const { deletePilgrimDocument } =
      await import('@/lib/services/pilgrim/pilgrim-document-service');

    await deletePilgrimDocument('doc-1');

    expect(removeMock).toHaveBeenCalledWith(['test-pilgrim/file.pdf']);
    expect(deleteEqMock).toHaveBeenCalledWith('id', 'doc-1');
    expect(documents.find((doc) => doc.id === 'doc-1')).toBeUndefined();
  });

  it('skips storage cleanup when the record has no document_url', async () => {
    documents = [{ id: 'doc-2', document_url: null }];

    const { deletePilgrimDocument } =
      await import('@/lib/services/pilgrim/pilgrim-document-service');

    await deletePilgrimDocument('doc-2');

    expect(removeMock).not.toHaveBeenCalled();
    expect(deleteEqMock).toHaveBeenCalledWith('id', 'doc-2');
  });

  it('throws DocumentNotFoundError for an unknown document id', async () => {
    const { deletePilgrimDocument, DocumentNotFoundError } =
      await import('@/lib/services/pilgrim/pilgrim-document-service');

    await expect(deletePilgrimDocument('missing-id')).rejects.toBeInstanceOf(DocumentNotFoundError);
    expect(removeMock).not.toHaveBeenCalled();
    expect(deleteEqMock).not.toHaveBeenCalled();
  });
});
