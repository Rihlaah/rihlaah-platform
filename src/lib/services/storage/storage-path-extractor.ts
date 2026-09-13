import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Extracts a storage file path from a Supabase storage URL.
 * Handles multiple URL formats: /public/{bucket}/, /sign/{bucket}/, {bucket}/ direct.
 */
export function extractStoragePath(url: string, bucketName: string): string | null {
  if (!url) {
    return null;
  }

  const fromPublicFormat = extractFromPublicFormat(url, bucketName);
  if (fromPublicFormat) {
    return fromPublicFormat;
  }

  const fromSignFormat = extractFromSignFormat(url, bucketName);
  if (fromSignFormat) {
    return fromSignFormat;
  }

  const fromBucketFormat = extractFromBucketFormat(url, bucketName);
  if (fromBucketFormat) {
    return fromBucketFormat;
  }

  return stripQueryString(url);
}

function extractFromPublicFormat(url: string, bucketName: string): string | null {
  const publicPath = `/public/${bucketName}/`;
  const publicIndex = url.indexOf(publicPath);
  if (publicIndex === -1) {
    return null;
  }
  return stripQueryString(url.substring(publicIndex + publicPath.length));
}

function extractFromSignFormat(url: string, bucketName: string): string | null {
  const signPath = `/sign/${bucketName}/`;
  const signIndex = url.indexOf(signPath);
  if (signIndex === -1) {
    return null;
  }
  return stripQueryString(url.substring(signIndex + signPath.length));
}

function extractFromBucketFormat(url: string, bucketName: string): string | null {
  const bucketPath = `${bucketName}/`;
  const bucketIndex = url.indexOf(bucketPath);
  if (bucketIndex === -1) {
    return null;
  }
  const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
  const cleaned = stripQueryString(pathAfterBucket);
  if (cleaned.startsWith(bucketPath)) {
    return cleaned.substring(bucketPath.length);
  }
  return cleaned;
}

function stripQueryString(value: string): string {
  const queryIndex = value.indexOf('?');
  return queryIndex !== -1 ? value.substring(0, queryIndex) : value;
}

interface BucketDeleteResult {
  bucket: string;
  deleted: number;
  failed: boolean;
}

export async function deleteStorageFiles(
  bucketName: string,
  filePaths: string[],
): Promise<BucketDeleteResult> {
  if (filePaths.length === 0) {
    return { bucket: bucketName, deleted: 0, failed: false };
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage.from(bucketName).remove(filePaths);

  return {
    bucket: bucketName,
    deleted: error ? 0 : filePaths.length,
    failed: !!error,
  };
}
