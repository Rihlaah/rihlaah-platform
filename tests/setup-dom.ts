// DOM-only setup: the jest-dom matchers (toBeInTheDocument, ...) are only
// meaningful in the jsdom project, so node-environment test files skip
// loading them.
import '@testing-library/jest-dom';

import { configure } from '@testing-library/react';

// findBy* and waitFor give up after 1s by default, which is too short on a busy CI host.
// Keep this below the test timeout, so a missing element still reports what was looked for.
const ASYNC_LOOKUP_TIMEOUT_MS = 10_000;

configure({ asyncUtilTimeout: ASYNC_LOOKUP_TIMEOUT_MS });
