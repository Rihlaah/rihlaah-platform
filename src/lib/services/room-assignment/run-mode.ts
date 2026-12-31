import type { RoomAssignmentRunMode } from './types';

const RUN_MODES: readonly unknown[] = [
  'unplaced_only',
  'rebuild',
] satisfies RoomAssignmentRunMode[];

/** The mode comes from the browser, so the server checks it before anything is read or written. */
export function isRoomAssignmentRunMode(value: unknown): value is RoomAssignmentRunMode {
  return RUN_MODES.includes(value);
}
