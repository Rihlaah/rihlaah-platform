import {
  hasPotentialContent,
  isChoice,
  isSameContent,
  type PotentialContent,
} from './potential-content';
import { PotentialTokenStore } from './potential-token-store';

// Card #860: sends what the visitor types in the Hajj form to the server, so the organizer sees
// people who never finish. Always the whole form, one request at a time, the newest wins. A failed
// save never disturbs the form: nothing here throws, and the next change sends everything again.

const TYPING_PAUSE_MS = 800;
const DEFAULT_WAIT_SECONDS = 60;
const MILLISECONDS_PER_SECOND = 1000;
const HTTP_NOT_FOUND = 404;
const HTTP_UNPROCESSABLE = 422;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

export interface PotentialSave extends PotentialContent {
  token: string;
  revision: number;
}

export interface PotentialErase {
  token: string;
  erase: true;
}

export type PotentialRequest = PotentialSave | PotentialErase;

export interface PotentialAnswer {
  status: number;
  retryAfterSeconds?: number;
}

export interface PotentialTransport {
  /** One request; may reject. */
  save: (request: PotentialRequest) => Promise<PotentialAnswer>;
  /** A request that outlives the page; `save` is used without it. */
  beacon?: (request: PotentialRequest) => void;
}

type Task = () => Promise<void>;

/** The season is gone or its registration closed: no later save can succeed. */
function isRefusedForGood({ status }: PotentialAnswer): boolean {
  return status === HTTP_NOT_FOUND || status === HTTP_UNPROCESSABLE;
}

export class PotentialSender {
  private readonly tokens: PotentialTokenStore;
  /** The form as last seen, sent or not. */
  private latest: PotentialContent | null = null;
  /** Not confirmed by the server yet. */
  private pending: PotentialContent | null = null;
  private inFlight: PotentialContent | null = null;
  private isDue = false;
  private isBusy = false;
  private isPaused = false;
  private isStopped = false;
  private isWaiting = false;
  private typingTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    storageKey: string,
    private readonly transport: PotentialTransport,
  ) {
    this.tokens = new PotentialTokenStore(storageKey);
  }

  /** The `potential_token` of the registration request; null when nothing was saved. */
  get token(): string | null {
    return this.quietly(() => this.tokens.token) ?? null;
  }

  /** The form as the page restored it. Sends nothing: only a change by the visitor does. */
  start(content: PotentialContent): void {
    this.quietly(() => {
      this.latest = content;
      this.run();
    });
  }

  /** The form after a change. The same content again is ignored. */
  change(content: PotentialContent): void {
    this.quietly(() => this.takeChange(content));
  }

  /** The visitor left a field: no reason to wait any longer. */
  flush(): void {
    this.quietly(() => {
      if (this.pending) {
        this.sendNow();
      }
    });
  }

  /** The page goes away: hand what the server may not have yet to the browser. */
  leave(): void {
    this.quietly(() => this.sendBeacons());
  }

  /** The registration goes out now: no save may overtake it. */
  pause(): void {
    this.isPaused = true;
    clearTimeout(this.typingTimer);
  }

  /** The registration was refused: go on where `pause` stopped. */
  resume(): void {
    this.isPaused = false;
    this.flush();
  }

  /** The registration was accepted: what the visitor types next is somebody else. */
  finish(): void {
    this.quietly(() => {
      this.isPaused = false;
      this.forgetUnsent();
      this.tokens.renew();
    });
  }

  /** The visitor wiped the form: the entry on the server goes too, after a save on its way. */
  erase(): void {
    this.quietly(() => {
      this.forgetUnsent();
      this.tokens.renewAndErase();
      this.run();
    });
  }

  /** Watches for the page going away; the returned function stops that and sends what is left. */
  listen(): () => void {
    const leave = () => this.leave();
    const leaveWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        this.leave();
      }
    };
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', leaveWhenHidden);
    return () => {
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', leaveWhenHidden);
      this.flush();
    };
  }

  private takeChange(content: PotentialContent): void {
    if (this.isStopped || isSameContent(content, this.latest)) {
      return;
    }
    const mayWait = !isChoice(this.latest, content);
    this.latest = content;
    if (content.website) {
      this.forgetUnsent();
      return;
    }
    this.pending = content;
    if (mayWait) {
      this.sendAfterPause();
    } else {
      this.sendNow();
    }
  }

  private sendAfterPause(): void {
    clearTimeout(this.typingTimer);
    this.isDue = false;
    if (!this.isPaused) {
      this.typingTimer = setTimeout(() => this.sendNow(), TYPING_PAUSE_MS);
    }
  }

  private sendNow(): void {
    clearTimeout(this.typingTimer);
    this.isDue = true;
    this.run();
  }

  private forgetUnsent(): void {
    clearTimeout(this.typingTimer);
    this.pending = null;
    this.inFlight = null;
    this.isDue = false;
  }

  private run(): void {
    void this.runTasks().catch(() => undefined);
  }

  private async runTasks(): Promise<void> {
    if (this.isBusy) {
      return;
    }
    this.isBusy = true;
    try {
      // An erase that fails is tried again at the next save or page load, not in this run.
      const triedErases = new Set<string>();
      for (let task = this.nextTask(triedErases); task; task = this.nextTask(triedErases)) {
        await task();
      }
    } finally {
      this.isBusy = false;
    }
  }

  private nextTask(triedErases: Set<string>): Task | null {
    if (this.isWaiting) {
      return null;
    }
    const token = this.tokens.tokensToErase.find((waiting) => !triedErases.has(waiting));
    if (token) {
      triedErases.add(token);
      return () => this.eraseEntry(token);
    }
    const { pending } = this;
    const maySave = this.isDue && !this.isPaused && !this.isStopped;
    return pending && maySave ? () => this.savePending(pending) : null;
  }

  private async eraseEntry(token: string): Promise<void> {
    const answer = await this.request({ token, erase: true });
    if (answer && answer.status < HTTP_SERVER_ERROR && !this.isWaiting) {
      this.tokens.confirmErased(token);
    }
  }

  private async savePending(content: PotentialContent): Promise<void> {
    this.isDue = false;
    if (!hasPotentialContent(content)) {
      this.pending = null;
      this.tokens.renewAndErase();
      return;
    }
    this.inFlight = content;
    const answer = await this.request({ ...this.tokens.nextSave(), ...content });
    this.inFlight = null;
    if (answer && isRefusedForGood(answer)) {
      this.isStopped = true;
      this.forgetUnsent();
    } else if (answer && answer.status < HTTP_SERVER_ERROR && !this.isWaiting) {
      this.pending = this.pending === content ? null : this.pending;
    }
  }

  /** The answer, or null when the request did not get through. Starts the wait after a 429. */
  private async request(request: PotentialRequest): Promise<PotentialAnswer | null> {
    try {
      const answer = await this.transport.save(request);
      if (answer.status === HTTP_TOO_MANY_REQUESTS) {
        this.waitFor(answer.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS);
      }
      return answer;
    } catch {
      return null;
    }
  }

  private waitFor(seconds: number): void {
    this.isWaiting = true;
    setTimeout(() => {
      this.isWaiting = false;
      this.isDue = true;
      this.run();
    }, seconds * MILLISECONDS_PER_SECOND);
  }

  private sendBeacons(): void {
    if (this.isWaiting || this.isPaused) {
      return;
    }
    const unsent = this.pending ?? this.inFlight;
    const isWiped = !!unsent && !hasPotentialContent(unsent);
    if (isWiped) {
      this.tokens.renewAndErase();
    }
    // Stays on the list: a beacon has no answer, and erasing twice does no harm.
    this.tokens.tokensToErase.forEach((token) => this.beacon({ token, erase: true }));
    if (unsent && !isWiped) {
      this.beacon({ ...this.tokens.nextSave(), ...unsent });
    }
    this.forgetUnsent();
  }

  private beacon(request: PotentialRequest): void {
    if (this.transport.beacon) {
      this.transport.beacon(request);
    } else {
      void this.transport.save(request).catch(() => undefined);
    }
  }

  private quietly<Result>(action: () => Result): Result | undefined {
    try {
      return action();
    } catch {
      return undefined;
    }
  }
}
