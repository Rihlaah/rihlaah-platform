// Card #683 (round 3): the ready Nusuk files per season and person, kept ONLY on this device, in
// IndexedDB so they survive a reload. Nothing here talks to a server. Without IndexedDB (private mode,
// old browser) the files live in memory and are gone after a reload; `isDevicePhotoStorePersistent`
// tells the page so it can say that once.

import type { NusukPhotoKind } from './nusuk-photo-rules';

const DATABASE_NAME = 'rihlaah-hajj-photos';
const DATABASE_VERSION = 1;
const STORE_NAME = 'photos';

/** Which season the files belong to: one organization page, one season. */
export interface DevicePhotoScope {
  orgSlug: string;
  seasonSlug: string;
}

interface StoredDevicePhoto {
  key: string;
  scope: string;
  personIndex: number;
  kind: NusukPhotoKind;
  file: File;
}

/** Per person (0 = main booker, 1.. = co-travellers) the ready files of this device. */
export type DevicePhotos = Record<number, Partial<Record<NusukPhotoKind, File>>>;

const memory = new Map<string, StoredDevicePhoto>();
const listeners = new Set<() => void>();
let database: Promise<IDBDatabase | null> | null = null;
let isPersistent = true;

export function devicePhotoScopeKey(scope: DevicePhotoScope): string {
  return `${scope.orgSlug}/${scope.seasonSlug}`;
}

export function devicePhotoKey(
  scope: DevicePhotoScope,
  personIndex: number,
  kind: NusukPhotoKind,
): string {
  return `${devicePhotoScopeKey(scope)}/${personIndex}/${kind}`;
}

/** Groups stored records per person. */
export function groupDevicePhotos(records: Iterable<StoredDevicePhoto>): DevicePhotos {
  const photos: DevicePhotos = {};
  for (const record of records) {
    photos[record.personIndex] = { ...photos[record.personIndex], [record.kind]: record.file };
  }
  return photos;
}

function requestResult<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(STORE_NAME, { keyPath: 'key' });
  };
  return requestResult(request).catch(() => null);
}

async function getDatabase(): Promise<IDBDatabase | null> {
  database ??= openDatabase().then((opened) => {
    isPersistent = opened !== null;
    return opened;
  });
  return database;
}

async function inStore<Result>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<Result>,
): Promise<Result | null> {
  const opened = await getDatabase();
  if (!opened) {
    return null;
  }
  try {
    return await requestResult(run(opened.transaction(STORE_NAME, mode).objectStore(STORE_NAME)));
  } catch {
    return null; // a full or blocked storage: the memory copy still serves this visit
  }
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

function recordsOf(scope: DevicePhotoScope): StoredDevicePhoto[] {
  const scopeKey = devicePhotoScopeKey(scope);
  return [...memory.values()].filter((record) => record.scope === scopeKey);
}

/** Every file of this season on this device. */
export async function loadDevicePhotos(scope: DevicePhotoScope): Promise<DevicePhotos> {
  const stored = await inStore('readonly', (store) => store.getAll());
  const scopeKey = devicePhotoScopeKey(scope);
  for (const record of (stored ?? []) as StoredDevicePhoto[]) {
    if (record.scope === scopeKey && !memory.has(record.key)) {
      memory.set(record.key, record);
    }
  }
  return groupDevicePhotos(recordsOf(scope));
}

export interface DevicePhoto {
  personIndex: number;
  kind: NusukPhotoKind;
  file: File;
}

export async function saveDevicePhoto(
  scope: DevicePhotoScope,
  { personIndex, kind, file }: DevicePhoto,
): Promise<void> {
  const key = devicePhotoKey(scope, personIndex, kind);
  const record = { key, scope: devicePhotoScopeKey(scope), personIndex, kind, file };
  memory.set(key, record);
  await inStore('readwrite', (store) => store.put(record));
  notify();
}

/** Removes the files of the given persons (both kinds). */
export async function removeDevicePhotos(
  scope: DevicePhotoScope,
  personIndexes: number[],
): Promise<void> {
  const keys = recordsOf(scope)
    .filter((record) => personIndexes.includes(record.personIndex))
    .map((record) => record.key);
  keys.forEach((key) => memory.delete(key));
  await Promise.all(keys.map((key) => inStore('readwrite', (store) => store.delete(key))));
  notify();
}

/** "Gegevens wissen" / "Foto's van dit apparaat wissen": every file of this season. */
export async function clearDevicePhotos(scope: DevicePhotoScope): Promise<void> {
  await loadDevicePhotos(scope);
  const indexes = recordsOf(scope).map((record) => record.personIndex);
  await removeDevicePhotos(scope, indexes);
}

export async function isDevicePhotoStorePersistent(): Promise<boolean> {
  await getDatabase();
  return isPersistent;
}

export function subscribeToDevicePhotos(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
