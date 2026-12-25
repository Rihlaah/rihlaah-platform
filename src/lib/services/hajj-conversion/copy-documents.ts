import 'server-only';

import {
  PASSPORT_PHOTO_DOCUMENT_LABEL,
  PASSPORT_PHOTO_DOCUMENT_TYPE,
} from '@/lib/passport-photo/passport-photo-rules';
import {
  copyStoredDocument,
  hasPilgrimDocument,
  insertPilgrimDocument,
  pilgrimDocumentUrl,
  removeStoredDocument,
} from '@/lib/repositories/hajj-conversion-store-repository';

import type {
  HajjConversionDocumentRpc,
  HajjConvertedDocument,
  HajjDocumentCopyKind,
  HajjDocumentOutcome,
} from './conversion-types';

// Card #772: copies the files of a converted registration to the pilgrims, the way booking
// completion moves a draft document, except that the source stays: the registration can be
// converted again after "Verkeerde reis". A document the pilgrim had already stays next to the new
// one, as after a booking.

const DRAFT_PREFIX = 'drafts/hajj/';

interface DocumentLabel {
  type: string;
  name: (source: string, traveller: string) => string;
}

// A passport keeps its file name and a passport photo names its pilgrim, as booking completion does.
const LABELS: Record<HajjDocumentCopyKind, DocumentLabel> = {
  passport: { type: 'passport', name: (source) => source.slice(source.lastIndexOf('/') + 1) },
  pasfoto: {
    type: PASSPORT_PHOTO_DOCUMENT_TYPE,
    name: (_source, traveller) => `${PASSPORT_PHOTO_DOCUMENT_LABEL} ${traveller}`.trim(),
  },
  nusuk_confirmation: {
    type: 'overig',
    name: (_source, traveller) => `Nusuk-bevestiging ${traveller}`.trim(),
  },
};

export type HajjDocumentCopy = HajjConvertedDocument & { pilgrimId: string };

/** The same source always gets the same place, so a second conversion finds the first copy. */
function destinationOf({ pilgrim_id, source_path }: HajjConversionDocumentRpc): string | null {
  if (!source_path.startsWith(DRAFT_PREFIX)) {
    return null;
  }
  return `${pilgrim_id}_hajj_${source_path.slice(DRAFT_PREFIX.length).replaceAll('/', '_')}`;
}

async function copyDocument(
  document: HajjConversionDocumentRpc,
  traveller: string,
): Promise<HajjDocumentOutcome> {
  const destination = destinationOf(document);
  if (!destination) {
    return 'failed';
  }
  const url = pilgrimDocumentUrl(destination);
  if (await hasPilgrimDocument({ pilgrimId: document.pilgrim_id, url })) {
    return 'present';
  }
  const copy = await copyStoredDocument(document.source_path, destination);
  if (copy === 'failed') {
    return 'failed';
  }
  const label = LABELS[document.kind];
  const added = await insertPilgrimDocument({
    pilgrimId: document.pilgrim_id,
    name: label.name(document.source_path, traveller),
    type: label.type,
    url,
  });
  if (!added && copy === 'copied') {
    await removeStoredDocument(destination);
  }
  return added ? 'copied' : 'failed';
}

async function copySafely(document: HajjConversionDocumentRpc, traveller: string) {
  try {
    return await copyDocument(document, traveller);
  } catch (error: unknown) {
    console.error('[hajj-conversion] copying a document failed', error);
    return 'failed';
  }
}

/** One file after the other; never throws. `names` maps a person id to the traveller's name. */
export async function copyHajjDocuments(
  documents: HajjConversionDocumentRpc[],
  names: ReadonlyMap<string, string>,
): Promise<HajjDocumentCopy[]> {
  const results: HajjDocumentCopy[] = [];
  for (const document of documents) {
    const name = names.get(document.person_id) ?? '';
    results.push({
      personId: document.person_id,
      pilgrimId: document.pilgrim_id,
      name,
      kind: document.kind,
      outcome: await copySafely(document, name),
    });
  }
  return results;
}
