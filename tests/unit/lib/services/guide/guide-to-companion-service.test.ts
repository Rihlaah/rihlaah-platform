import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GuideIsLeadGuideError,
  GuideNotFoundError,
} from '@/lib/services/guide/guide-manage-service';
import {
  convertGuideToCompanion,
  GuideConversionRefusedError,
} from '@/lib/services/guide/guide-to-companion-service';

// Card #869: the files of a converted guide move to the bucket of pilgrims, and nothing is lost
// when the conversion is refused.

const GUIDE_ID = 'guide-1';
const SOURCE = `guide-documents/${GUIDE_ID}_17_Paspoort.pdf`;
const url = (bucket: string, path: string) =>
  `https://x.test/storage/v1/object/public/${bucket}/${path}`;

const mocks = vi.hoisted(() => ({
  rows: [] as Record<string, unknown>[],
  rpc: vi.fn(),
  copy: vi.fn(),
  exists: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: mocks.rpc,
    from: () => ({
      select: () => ({
        eq: () => ({ not: async () => ({ data: mocks.rows, error: null }) }),
      }),
    }),
    storage: {
      from: (bucket: string) => ({
        copy: mocks.copy,
        exists: mocks.exists,
        remove: (paths: string[]) => mocks.remove(bucket, paths),
        getPublicUrl: (path: string) => ({ data: { publicUrl: url(bucket, path) } }),
      }),
    },
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rows = [
    {
      document_name: 'Paspoort',
      document_type: 'passport',
      document_url: url('guide-documents', SOURCE),
    },
  ];
  mocks.rpc.mockResolvedValue({ data: [], error: null });
  mocks.copy.mockResolvedValue({ error: null });
  mocks.exists.mockResolvedValue({ data: true });
  mocks.remove.mockResolvedValue({ error: null });
});

describe('convertGuideToCompanion', () => {
  it('moves the documents to the pilgrim, then removes the files of the guide', async () => {
    const pilgrimId = await convertGuideToCompanion(GUIDE_ID, '2-persoons');

    const target = `pilgrim-documents/${pilgrimId}_17_Paspoort.pdf`;
    expect(mocks.copy).toHaveBeenCalledWith(SOURCE, target, {
      destinationBucket: 'pilgrim-documents',
    });
    expect(mocks.rpc).toHaveBeenCalledWith('rpc_guide_to_staff_pilgrim', {
      p_guide_id: GUIDE_ID,
      p_pilgrim_id: pilgrimId,
      p_room_type: '2-persoons',
      p_documents: [
        {
          document_name: 'Paspoort',
          document_type: 'passport',
          document_url: url('pilgrim-documents', target),
        },
      ],
    });
    expect(mocks.remove.mock.calls).toEqual([['guide-documents', [SOURCE]]]);
  });

  it('removes only its own copies when the database refuses', async () => {
    mocks.rpc.mockResolvedValue({ error: { message: 'pilgrim_exists' } });

    await expect(convertGuideToCompanion(GUIDE_ID, null)).rejects.toMatchObject({
      code: 'PILGRIM_EXISTS',
      messageKey: 'pilgrimExists',
    });
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(mocks.remove.mock.calls[0]?.[0]).toBe('pilgrim-documents');
  });

  it('changes nothing in the database when a file cannot be copied', async () => {
    mocks.copy.mockResolvedValue({ error: { message: 'storage down' } });

    await expect(convertGuideToCompanion(GUIDE_ID, null)).rejects.toThrow('storage down');
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('goes on without a document whose file is already gone', async () => {
    mocks.exists.mockResolvedValue({ data: false });

    await convertGuideToCompanion(GUIDE_ID, null);

    expect(mocks.copy).not.toHaveBeenCalled();
    expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({ p_documents: [] });
  });

  it.each([
    ['guide_not_found', GuideNotFoundError],
    ['lead_guide', GuideIsLeadGuideError],
    ['date_of_birth_missing', GuideConversionRefusedError],
    ['room_type_missing', GuideConversionRefusedError],
  ])('maps the refusal %s', async (message, errorClass) => {
    mocks.rpc.mockResolvedValue({ error: { message, details: 'Umrah mei' } });
    await expect(convertGuideToCompanion(GUIDE_ID, null)).rejects.toBeInstanceOf(errorClass);
  });
});
