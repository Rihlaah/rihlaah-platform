const STORAGE_KEY_PREFIX = 'pilgrim_photo_upload_';

function storageKey(pilgrimId: string): string {
  return `${STORAGE_KEY_PREFIX}${pilgrimId}`;
}

function getSessionStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return window.sessionStorage;
}

export function markPilgrimPhotoUploading(pilgrimId: string): void {
  const storage = getSessionStorage();
  storage?.setItem(storageKey(pilgrimId), 'uploading');
}

export function markPilgrimPhotoFailed(pilgrimId: string): void {
  const storage = getSessionStorage();
  storage?.setItem(storageKey(pilgrimId), 'error');
}

export function clearPilgrimPhotoUpload(pilgrimId: string): void {
  const storage = getSessionStorage();
  storage?.removeItem(storageKey(pilgrimId));
}

export function getPilgrimPhotoUploadStatus(pilgrimId: string): 'idle' | 'uploading' | 'error' {
  const storage = getSessionStorage();
  const value = storage?.getItem(storageKey(pilgrimId));
  if (value === 'uploading' || value === 'error') {
    return value;
  }
  return 'idle';
}
