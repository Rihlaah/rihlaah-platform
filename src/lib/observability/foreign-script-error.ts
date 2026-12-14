import type { ErrorEvent, StackFrame } from '@sentry/nextjs';

// Sentry 168022006 / 168024251: a visitor's browser can run its own code in
// our pages (Chrome's page translation, extensions, in-app browsers). Its
// errors carry a stack, but not one frame of it is ours, and there is nothing
// to fix. Our own code always runs from the Next.js bundle under `/_next/`.

const OWN_BUNDLE_PATH = '/_next/';

function stackFramesOf(event: ErrorEvent): StackFrame[] {
  const exceptions = event.exception?.values ?? [];
  return exceptions.flatMap((exception) => exception.stacktrace?.frames ?? []);
}

function isOwnFrame(frame: StackFrame): boolean {
  return (frame.filename ?? frame.abs_path ?? '').includes(OWN_BUNDLE_PATH);
}

/**
 * True when the event has a stack and none of its frames is from our bundle.
 * An event without any stack is kept: it could still be ours.
 */
export function isForeignScriptError(event: ErrorEvent): boolean {
  const frames = stackFramesOf(event).filter((frame) => frame.filename ?? frame.abs_path);
  return frames.length > 0 && !frames.some(isOwnFrame);
}
