// Card #687: localStorage / sessionStorage that never throws (private mode, blocked storage). When
// the browser refuses, the value lives in memory for the rest of the page load.

type StorageKind = 'local' | 'session';

const memory: Record<StorageKind, Map<string, string>> = {
  local: new Map(),
  session: new Map(),
};

function storageOf(kind: StorageKind): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function readStoredValue(kind: StorageKind, key: string): string | null {
  try {
    const stored = storageOf(kind)?.getItem(key) ?? null;
    return stored ?? memory[kind].get(key) ?? null;
  } catch {
    return memory[kind].get(key) ?? null;
  }
}

export function writeStoredValue(kind: StorageKind, key: string, value: string): void {
  memory[kind].set(key, value);
  try {
    storageOf(kind)?.setItem(key, value);
  } catch {
    // Kept in memory above.
  }
}

export function clearStoredMemoryForTests(): void {
  memory.local.clear();
  memory.session.clear();
}
