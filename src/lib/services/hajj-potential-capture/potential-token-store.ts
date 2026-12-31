// Card #860: which potential belongs to this browser: a random token per season in localStorage,
// so one visitor stays one entry after a reload. Read again at every use, because another tab may
// have sent or wiped the form. When the browser refuses storage it lasts for the page load.

interface PotentialRecord {
  token: string | null;
  /** The revision of the last save under this token. */
  revision: number;
  /** Tokens of entries the visitor wiped, until the server confirmed it. */
  erase: string[];
}

const TOKEN_BYTES = 24;
const HEX_BASE = 16;
const HEX_DIGITS = 2;
const TOKEN_PATTERN = /^[0-9a-f]{48}$/;

export function hajjPotentialStorageKey(orgSlug: string, seasonSlug: string): string {
  return `rihlaah-hajj-potential-${orgSlug}-${seasonSlug}`;
}

function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return Array.from(bytes, (byte) => byte.toString(HEX_BASE).padStart(HEX_DIGITS, '0')).join('');
}

function isToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

function parseRecord(raw: string | null): PotentialRecord {
  try {
    const stored = JSON.parse(raw ?? '{}') as Partial<PotentialRecord>;
    return {
      token: isToken(stored.token) ? stored.token : null,
      revision: Number.isSafeInteger(stored.revision) ? stored.revision! : 0,
      erase: Array.isArray(stored.erase) ? stored.erase.filter(isToken) : [],
    };
  } catch {
    return { token: null, revision: 0, erase: [] };
  }
}

export class PotentialTokenStore {
  private memory: string | null = null;
  private isStorageRefused = false;

  constructor(private readonly storageKey: string) {}

  /** The token of the current entry, or null when nothing was saved yet. */
  get token(): string | null {
    return this.read().token;
  }

  get tokensToErase(): string[] {
    return this.read().erase;
  }

  /** The token (made at the first save) and a revision higher than every earlier one. */
  nextSave(now: number = Date.now()): { token: string; revision: number } {
    const record = this.read();
    const next = {
      token: record.token ?? createToken(),
      revision: Math.max(record.revision + 1, now),
    };
    this.write({ ...record, ...next });
    return next;
  }

  /** Whatever comes next is a new entry; the old one stays on the server. */
  renew(): void {
    this.write({ ...this.read(), token: null, revision: 0 });
  }

  /** Whatever comes next is a new entry; the old one waits to be erased. */
  renewAndErase(): void {
    const { token, erase } = this.read();
    if (token) {
      this.write({ token: null, revision: 0, erase: [...erase, token] });
    }
  }

  confirmErased(token: string): void {
    const record = this.read();
    this.write({ ...record, erase: record.erase.filter((waiting) => waiting !== token) });
  }

  private read(): PotentialRecord {
    return parseRecord(this.readRaw());
  }

  private readRaw(): string | null {
    if (this.isStorageRefused) {
      return this.memory;
    }
    try {
      return window.localStorage.getItem(this.storageKey);
    } catch {
      this.isStorageRefused = true;
      return this.memory;
    }
  }

  private write(record: PotentialRecord): void {
    this.memory = JSON.stringify(record);
    if (this.isStorageRefused) {
      return;
    }
    try {
      window.localStorage.setItem(this.storageKey, this.memory);
    } catch {
      this.isStorageRefused = true;
    }
  }
}
