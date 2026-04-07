import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface DeleteResult {
  bucket: string;
  deleted: number;
  failed: boolean;
}

function extractPathByPublicSegment(url: string, bucketName: string): string | null {
  const publicPath = `/public/${bucketName}/`;
  const publicIndex = url.indexOf(publicPath);
  if (publicIndex !== -1) {
    return url.substring(publicIndex + publicPath.length);
  }
  return null;
}

function extractPathByBucketSegment(url: string, bucketName: string): string | null {
  const bucketPath = `${bucketName}/`;
  const bucketIndex = url.indexOf(bucketPath);
  if (bucketIndex === -1) {
    return null;
  }
  const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
  const queryIndex = pathAfterBucket.indexOf('?');
  return queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
}

function stripQueryString(url: string): string {
  const queryIndex = url.indexOf('?');
  return queryIndex !== -1 ? url.substring(0, queryIndex) : url;
}

export function extractStoragePath(url: string, bucketName: string): string | null {
  if (!url) {
    return null;
  }

  const byPublic = extractPathByPublicSegment(url, bucketName);
  if (byPublic) {
    return byPublic;
  }

  const byBucket = extractPathByBucketSegment(url, bucketName);
  if (byBucket) {
    return byBucket;
  }

  return stripQueryString(url);
}

export async function deleteStorageFiles(
  bucketName: string,
  filePaths: string[],
): Promise<DeleteResult> {
  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin.storage.from(bucketName).remove(filePaths);

  return {
    bucket: bucketName,
    deleted: error ? 0 : filePaths.length,
    failed: !!error,
  };
}
