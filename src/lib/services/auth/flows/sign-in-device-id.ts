// Card #587: one random id per browser, sent with every sign-in so the backend
// can tell a known device from a stranger. Stored under one key; when storage
// is unavailable no id is sent (the backend then counts the address only).

export const SIGN_IN_DEVICE_ID_KEY = 'rihlaah.sign-in-device-id';

const DEVICE_ID_PATTERN = /^[\x21-\x7e]{16,128}$/;

function newDeviceId(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
}

function readStoredId(storage: Storage): string | null {
  const stored = storage.getItem(SIGN_IN_DEVICE_ID_KEY);
  return stored && DEVICE_ID_PATTERN.test(stored) ? stored : null;
}

/** The browser's device id (created once), or undefined without storage. */
export function getSignInDeviceId(): string | undefined {
  try {
    const storage = window.localStorage;
    const existing = readStoredId(storage);
    if (existing) {
      return existing;
    }
    const created = newDeviceId();
    storage.setItem(SIGN_IN_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return undefined;
  }
}
