import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { deleteStorageFiles, extractStoragePath } from '../storage/storage-path-extractor';
import { GuideIsLeadGuideError, GuideNotFoundError } from './guide-manage-service';

// Card #869: a guide becomes a travel companion ("Reismedewerker"). The database does it in one
// step (rpc_guide_to_staff_pilgrim); only the document files are moved here, because pilgrim
// documents are read from another bucket.

const GUIDE_BUCKET = 'guide-documents';
const PILGRIM_BUCKET = 'pilgrim-documents';

/** Refusals of the database, with the text key in trips.guides.serverMessages. */
const REFUSALS = {
  pilgrim_exists: { code: 'PILGRIM_EXISTS', messageKey: 'pilgrimExists' },
  date_of_birth_missing: { code: 'DATE_OF_BIRTH_MISSING', messageKey: 'dateOfBirthMissing' },
  room_type_missing: { code: 'ROOM_TYPE_MISSING', messageKey: 'roomTypeMissing' },
} as const;

type RefusalReason = keyof typeof REFUSALS;

export class GuideConversionRefusedError extends Error {
  readonly code: (typeof REFUSALS)[RefusalReason]['code'];
  readonly messageKey: (typeof REFUSALS)[RefusalReason]['messageKey'];

  constructor(reason: RefusalReason) {
    super(`Guide cannot become a travel companion: ${reason}`);
    this.name = 'GuideConversionRefusedError';
    this.code = REFUSALS[reason].code;
    this.messageKey = REFUSALS[reason].messageKey;
  }
}

interface GuideDocumentRow {
  document_name: string;
  document_type: string | null;
  document_url: string;
}

interface CopiedDocument {
  row: GuideDocumentRow;
  sourcePath: string;
  targetPath: string;
}

async function fetchGuideDocuments(guideId: string): Promise<GuideDocumentRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('guide_documents')
    .select('document_name, document_type, document_url')
    .eq('guide_id', guideId)
    .not('document_url', 'is', null);
  if (error) {
    throw new Error(`Failed to read the guide documents: ${error.message}`);
  }
  return data as GuideDocumentRow[];
}

/** The owner id in the name decides who may open the file, so it becomes the pilgrim's. */
function pilgrimDocumentPath(sourcePath: string, guideId: string, pilgrimId: string): string {
  const fileName = sourcePath.split('/').pop() ?? sourcePath;
  const ownName = fileName.startsWith(`${guideId}_`)
    ? fileName.slice(guideId.length + 1)
    : fileName;
  return `${PILGRIM_BUCKET}/${pilgrimId}_${ownName}`;
}

/** Copies the encrypted bytes as they are; null when the file is already gone. */
async function copyDocument(
  row: GuideDocumentRow,
  owner: { guideId: string; pilgrimId: string },
): Promise<CopiedDocument | null> {
  const sourcePath = extractStoragePath(row.document_url, GUIDE_BUCKET);
  if (!sourcePath) {
    return null;
  }
  const targetPath = pilgrimDocumentPath(sourcePath, owner.guideId, owner.pilgrimId);
  const storage = getSupabaseAdmin().storage;
  const { data: exists } = await storage.from(GUIDE_BUCKET).exists(sourcePath);
  if (!exists) {
    return null;
  }
  const { error } = await storage
    .from(GUIDE_BUCKET)
    .copy(sourcePath, targetPath, { destinationBucket: PILGRIM_BUCKET });
  if (error) {
    throw new Error(`Failed to copy a guide document: ${error.message}`);
  }
  const { publicUrl } = storage.from(PILGRIM_BUCKET).getPublicUrl(targetPath).data;
  return { row: { ...row, document_url: publicUrl }, sourcePath, targetPath };
}

function asRefusal(error: { message: string; details?: string | null }): Error {
  if (error.message === 'guide_not_found') {
    return new GuideNotFoundError('converted');
  }
  if (error.message === 'lead_guide') {
    return new GuideIsLeadGuideError([error.details ?? null]);
  }
  if (error.message in REFUSALS) {
    return new GuideConversionRefusedError(error.message as RefusalReason);
  }
  return new Error(`Failed to convert the guide: ${error.message}`);
}

async function convertInDatabase(params: {
  guideId: string;
  pilgrimId: string;
  roomType: string | null;
  documents: GuideDocumentRow[];
}): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc('rpc_guide_to_staff_pilgrim', {
    p_guide_id: params.guideId,
    p_pilgrim_id: params.pilgrimId,
    p_room_type: params.roomType,
    p_documents: params.documents,
  });
  if (error) {
    throw asRefusal(error);
  }
}

/** Left-over files harm nobody; the work itself stands. */
async function removeFilesSafely(bucket: string, paths: string[]): Promise<void> {
  const { failed } = await deleteStorageFiles(bucket, paths);
  if (failed) {
    console.error(`[guide-to-companion] ${paths.length} file(s) left in ${bucket}`);
  }
}

async function copyDocuments(guideId: string, pilgrimId: string): Promise<CopiedDocument[]> {
  const rows = await fetchGuideDocuments(guideId);
  const results = await Promise.allSettled(
    rows.map((row) => copyDocument(row, { guideId, pilgrimId })),
  );
  const copied = results.flatMap((result) =>
    result.status === 'fulfilled' && result.value ? [result.value] : [],
  );
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    await removeFilesSafely(
      PILGRIM_BUCKET,
      copied.map(({ targetPath }) => targetPath),
    );
    throw failure.reason;
  }
  return copied;
}

/** Answers the id of the new pilgrim. The caller checks who may do this. */
export async function convertGuideToCompanion(
  guideId: string,
  roomType: string | null,
): Promise<string> {
  const pilgrimId = crypto.randomUUID();
  const copied = await copyDocuments(guideId, pilgrimId);
  try {
    await convertInDatabase({
      guideId,
      pilgrimId,
      roomType,
      documents: copied.map(({ row }) => row),
    });
  } catch (error) {
    await removeFilesSafely(
      PILGRIM_BUCKET,
      copied.map(({ targetPath }) => targetPath),
    );
    throw error;
  }
  await removeFilesSafely(
    GUIDE_BUCKET,
    copied.map(({ sourcePath }) => sourcePath),
  );
  return pilgrimId;
}
