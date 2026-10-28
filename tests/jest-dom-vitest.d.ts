// Vitest 5 changed the generics of `Assertion` to <R, T>, so the stock
// `@testing-library/jest-dom/vitest` augmentation no longer merges. Extend
// the `Matchers` interface (which vitest folds into `Assertion`) instead.
import type { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';

/* eslint-disable @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unused-vars --
   declaration merging requires the exact type-parameter names of vitest's Matchers<R, T> */
declare module 'vitest' {
  interface Matchers<R extends void | Promise<void>, T> extends TestingLibraryMatchers<
    unknown,
    R
  > {}
}
