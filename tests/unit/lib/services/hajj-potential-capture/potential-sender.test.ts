// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { potentialContentOf } from '@/lib/services/hajj-potential-capture/potential-content';
import {
  type PotentialAnswer,
  type PotentialErase,
  type PotentialRequest,
  type PotentialSave,
  PotentialSender,
} from '@/lib/services/hajj-potential-capture/potential-sender';
import { hajjPotentialStorageKey } from '@/lib/services/hajj-potential-capture/potential-token-store';

// Card #860: one visitor is one potential, however they type.

const WAIT = { debounce: 800, slow: 900, halfMinute: 30_000, minute: 60_000, hour: 3_600_000 };
const KEY = hajjPotentialStorageKey('demo', '2027');
const SAVED: PotentialAnswer = { status: 204 };
const EMPTY = { first_name: '', companion_count: 0, consent: false, website: '' };

const save = vi.fn<(request: PotentialRequest) => Promise<PotentialAnswer>>();
const beacon = vi.fn<(request: PotentialRequest) => void>();

const form = (values: Record<string, unknown> = {}) => potentialContentOf({ ...EMPTY, ...values });
const saves = () =>
  save.mock.calls.map(([request]) => request).filter((r): r is PotentialSave => 'fields' in r);
const erases = () =>
  save.mock.calls.map(([request]) => request).filter((r): r is PotentialErase => 'erase' in r);
const savedNames = () => saves().map(({ fields }) => fields.first_name);
const settle = () => vi.advanceTimersByTimeAsync(0);
const pauseTyping = () => vi.advanceTimersByTimeAsync(WAIT.debounce);

function senderOf() {
  const sender = new PotentialSender(KEY, { save, beacon });
  sender.start(form());
  return sender;
}

async function type(sender: PotentialSender, text: string, delay: number) {
  for (let length = 1; length <= text.length; length += 1) {
    sender.change(form({ first_name: text.slice(0, length) }));
    await vi.advanceTimersByTimeAsync(delay);
  }
}

/** A save that waits until the test answers it. */
function heldSave() {
  let answer: (value: PotentialAnswer) => void = () => undefined;
  save.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  return (value: PotentialAnswer = SAVED) => {
    answer(value);
    return settle();
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  save.mockReset().mockResolvedValue(SAVED);
  beacon.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('typing', () => {
  it('sends one save for a name typed quickly', async () => {
    await type(senderOf(), 'anass', 100);
    await pauseTyping();
    expect(savedNames()).toEqual(['anass']);
    expect(saves()[0]).toMatchObject({ token: expect.stringMatching(/^[0-9a-f]{48}$/) });
  });

  it('keeps one token and a rising revision for a name typed slowly', async () => {
    await type(senderOf(), 'anass', 1000);
    expect(savedNames()).toEqual(['a', 'an', 'ana', 'anas', 'anass']);
    expect(new Set(saves().map(({ token }) => token)).size).toBe(1);
    const revisions = saves().map(({ revision }) => revision);
    expect(revisions).toEqual([...revisions].sort((a, b) => a - b));
    expect(new Set(revisions).size).toBe('anass'.length);
  });

  it('keeps the token after a reload and stays ahead of a clock that went back', async () => {
    await type(senderOf(), 'a', WAIT.debounce);
    vi.setSystemTime(Date.now() - WAIT.hour);
    const reloaded = new PotentialSender(KEY, { save, beacon });
    reloaded.start(form({ first_name: 'a' }));
    reloaded.change(form({ first_name: 'an' }));
    await pauseTyping();
    const [first, second] = saves();
    expect(second!.token).toBe(first!.token);
    expect(second!.revision).toBe(first!.revision + 1);
  });

  it('sends the whole form each time', async () => {
    const sender = senderOf();
    sender.change(form({ first_name: 'Anass', email: 'a' }));
    sender.change(form({ first_name: 'Anass', email: 'an' }));
    await pauseTyping();
    expect(saves()[0]!.fields).toEqual({
      first_name: 'Anass',
      email: 'an',
      companion_count: 0,
      consent: false,
    });
  });

  it.each([
    ['a radio', { gender: 'female' }],
    ['a tick', { consent: true }],
    ['a yes/no question', { custom_answers: { diet: false } }],
    ['a photo', { photo_path: 'drafts/hajj/x/0/pasfoto_1.png', draft_id: 'x', draft_token: 'y' }],
  ])('saves %s at once', async (_label, choice) => {
    senderOf().change(form(choice));
    await settle();
    expect(save).toHaveBeenCalledOnce();
    expect(potentialContentOf({ ...choice })).toEqual(
      'photo_path' in choice ? { fields: {}, ...choice } : { fields: choice },
    );
  });

  it('waits for the pause in a text question', async () => {
    senderOf().change(form({ custom_answers: { diet: 'v' } }));
    await settle();
    expect(save).not.toHaveBeenCalled();
    await pauseTyping();
    expect(save).toHaveBeenCalledOnce();
  });

  it('saves at once when the visitor leaves the field, and only once', async () => {
    const sender = senderOf();
    sender.change(form({ first_name: 'Anass' }));
    sender.flush();
    await pauseTyping();
    sender.flush();
    await settle();
    expect(savedNames()).toEqual(['Anass']);
  });
});

describe('what is never saved', () => {
  it('sends nothing for a restored form until it changes', async () => {
    const sender = new PotentialSender(KEY, { save, beacon });
    sender.start(form({ first_name: 'Anass' }));
    sender.change(form({ first_name: 'Anass' }));
    sender.flush();
    sender.leave();
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();

    sender.change(form({ first_name: 'Anass', email: 'a' }));
    await pauseTyping();
    expect(saves()[0]!.fields).toMatchObject({ first_name: 'Anass', email: 'a' });
  });

  it('sends nothing for default values', async () => {
    senderOf().change(form({ registered_for: 'self', news_mail: false }));
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
  });

  it('sends nothing once the honeypot is filled', async () => {
    const sender = senderOf();
    sender.change(form({ first_name: 'bot' }));
    sender.change(form({ first_name: 'bot', website: 'https://spam.test' }));
    sender.leave();
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
  });
});

describe('one request at a time', () => {
  it('sends only the newest form after the one in flight', async () => {
    const answer = heldSave();
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    await type(sender, 'anass', WAIT.slow);
    expect(savedNames()).toEqual(['a']);
    await answer();
    expect(savedNames()).toEqual(['a', 'anass']);
  });
});

describe('leaving the page', () => {
  it('hands the unsent form to a beacon', async () => {
    const sender = senderOf();
    const stop = sender.listen();
    sender.change(form({ first_name: 'Anass' }));
    window.dispatchEvent(new Event('pagehide'));
    expect(beacon).toHaveBeenCalledWith(
      expect.objectContaining({ fields: expect.objectContaining({ first_name: 'Anass' }) }),
    );
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
    stop();
  });

  it('repeats a save that is still on its way, with a higher revision, once', async () => {
    const answer = heldSave();
    const sender = senderOf();
    const stop = sender.listen();
    await type(sender, 'a', WAIT.debounce);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
    expect(beacon).toHaveBeenCalledOnce();
    const sent = beacon.mock.calls[0]![0] as PotentialSave;
    expect(sent.token).toBe(saves()[0]!.token);
    expect(sent.revision).toBeGreaterThan(saves()[0]!.revision);
    await answer();
    stop();
  });

  it('sends nothing when the server has everything', async () => {
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    sender.leave();
    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends what is left when the form disappears from the page', async () => {
    const sender = senderOf();
    const stop = sender.listen();
    sender.change(form({ first_name: 'Anass' }));
    stop();
    await settle();
    expect(savedNames()).toEqual(['Anass']);
  });
});

describe('erasing', () => {
  it('cancels the pending save, erases the entry and starts a new one', async () => {
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    const [{ token }] = saves() as [PotentialSave];
    sender.change(form({ first_name: 'an' }));
    sender.erase();
    sender.change(form());
    await pauseTyping();
    expect(savedNames()).toEqual(['a']);
    expect(erases()).toEqual([{ token, erase: true }]);

    await type(sender, 'b', WAIT.debounce);
    expect(saves()[1]!.token).not.toBe(token);
  });

  it('waits for the save on its way', async () => {
    const answer = heldSave();
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    sender.erase();
    await settle();
    expect(erases()).toHaveLength(0);
    sender.leave();
    expect(beacon).toHaveBeenCalledExactlyOnceWith({ token: saves()[0]!.token, erase: true });
    await answer();
    expect(erases()).toEqual([{ token: saves()[0]!.token, erase: true }]);
  });

  it('erases when the visitor empties every field', async () => {
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    sender.change(form());
    await pauseTyping();
    expect(erases()).toEqual([{ token: saves()[0]!.token, erase: true }]);
  });

  it('sends nothing when nothing was ever saved', async () => {
    const sender = senderOf();
    sender.change(form({ first_name: 'a' }));
    sender.erase();
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
  });

  it('tries a failed erase again at the next page load', async () => {
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    save.mockRejectedValueOnce(new Error('offline'));
    sender.erase();
    await vi.advanceTimersByTimeAsync(WAIT.minute);
    expect(erases()).toHaveLength(1);

    senderOf();
    await settle();
    expect(erases()).toHaveLength(2);
    senderOf();
    await settle();
    expect(erases()).toHaveLength(2);
  });
});

describe('sending the registration', () => {
  it('cancels the pending save and gives the next person a new token', async () => {
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    const { token } = sender;
    expect(token).toBe(saves()[0]!.token);
    sender.change(form({ first_name: 'an' }));
    sender.pause();
    sender.flush();
    sender.leave();
    await pauseTyping();
    sender.finish();
    sender.change(form());
    await pauseTyping();
    expect(savedNames()).toEqual(['a']);
    expect(beacon).not.toHaveBeenCalled();
    expect(erases()).toHaveLength(0);
    expect(sender.token).toBeNull();

    await type(sender, 'b', WAIT.debounce);
    expect(saves()[1]!.token).not.toBe(token);
  });

  it('sends what was held back when the registration is refused', async () => {
    const sender = senderOf();
    sender.change(form({ first_name: 'an' }));
    sender.pause();
    sender.change(form({ first_name: 'ana' }));
    await pauseTyping();
    expect(save).not.toHaveBeenCalled();
    sender.resume();
    await settle();
    expect(savedNames()).toEqual(['ana']);
  });
});

describe('failures', () => {
  it.each([
    ['no connection', () => save.mockRejectedValue(new Error('offline'))],
    ['a server error', () => save.mockResolvedValue({ status: 500 })],
  ])('does not repeat after %s; the next change sends everything', async (_label, fail) => {
    fail();
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    await vi.advanceTimersByTimeAsync(WAIT.hour);
    expect(save).toHaveBeenCalledOnce();

    save.mockResolvedValue(SAVED);
    sender.change(form({ first_name: 'an' }));
    await pauseTyping();
    expect(savedNames()).toEqual(['a', 'an']);
    expect(saves()[1]!.token).toBe(saves()[0]!.token);
  });

  it.each([
    ['an unknown season', { status: 404 }],
    ['a closed registration', { status: 422 }],
  ])('stops for good after %s', async (_label, answer) => {
    save.mockResolvedValue(answer);
    const sender = senderOf();
    await type(sender, 'anass', WAIT.slow);
    sender.leave();
    expect(save).toHaveBeenCalledOnce();
    expect(beacon).not.toHaveBeenCalled();
  });

  it('waits as long as a 429 says, then sends the newest form', async () => {
    save.mockResolvedValueOnce({ status: 429, retryAfterSeconds: 30 });
    const sender = senderOf();
    await type(sender, 'anass', WAIT.slow);
    sender.leave();
    expect(save).toHaveBeenCalledOnce();
    expect(beacon).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(WAIT.halfMinute);
    expect(savedNames()).toEqual(['a', 'anass']);
  });

  it('keeps one token in memory when the browser refuses storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await type(senderOf(), 'an', WAIT.debounce);
    expect(saves()).toHaveLength(2);
    expect(saves()[1]!.token).toBe(saves()[0]!.token);
  });

  it('keeps one token when storage reads but does not write', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    await type(senderOf(), 'an', WAIT.debounce);
    expect(saves()[1]!.token).toBe(saves()[0]!.token);
  });

  it('never throws, also without a source of random numbers', async () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => {
      throw new Error('no random');
    });
    const sender = senderOf();
    await type(sender, 'a', WAIT.debounce);
    sender.change(form({ first_name: 'an' }));
    expect(() => sender.leave()).not.toThrow();
    expect(save).not.toHaveBeenCalled();
  });
});
