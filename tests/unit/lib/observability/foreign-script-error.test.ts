import { describe, expect, it } from 'vitest';

import { isForeignScriptError } from '@/lib/observability/foreign-script-error';

import type { ErrorEvent } from '@sentry/nextjs';

function eventWithFrames(...filenames: string[]): ErrorEvent {
  return {
    type: undefined,
    exception: {
      values: [
        {
          type: 'RangeError',
          value: 'Maximum call stack size exceeded.',
          stacktrace: { frames: filenames.map((filename) => ({ filename, function: 'Dk' })) },
        },
      ],
    },
  };
}

describe('isForeignScriptError', () => {
  it('flags a stack that only runs in a script injected into the page (Sentry 168022006)', () => {
    const event = eventWithFrames(
      'https://celebrityhajj.nl/hadj/hadj-2027',
      'https://celebrityhajj.nl/hadj/hadj-2027',
    );
    expect(isForeignScriptError(event)).toBe(true);
  });

  it('flags a stack that only runs in a browser extension', () => {
    expect(isForeignScriptError(eventWithFrames('chrome-extension://abc/content.js'))).toBe(true);
  });

  it('keeps a stack with a frame from our bundle', () => {
    const event = eventWithFrames(
      'https://celebrityhajj.nl/hadj/hadj-2027',
      'app:///_next/static/immutable/chunks/0plu0r08p5pir.js',
    );
    expect(isForeignScriptError(event)).toBe(false);
  });

  it('keeps an event without a stack', () => {
    expect(isForeignScriptError({ type: undefined, message: 'Error: Na' })).toBe(false);
    expect(isForeignScriptError(eventWithFrames())).toBe(false);
  });
});
