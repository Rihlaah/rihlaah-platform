import 'server-only';

import { removeHajjDraftFiles } from '@/lib/repositories/hajj-registration-repository';

/** Removes an upload that no column ended up pointing at; a failure only leaves an orphan. */
export async function removeUnusedUpload(path: string): Promise<void> {
  try {
    await removeHajjDraftFiles([path]);
  } catch {
    console.error('[hajj-add-document] could not remove an unused upload');
  }
}
