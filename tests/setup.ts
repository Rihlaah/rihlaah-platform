import { vi } from 'vitest';

// Mock: next/navigation
// Prevents "useRouter must be used within Router" errors in jsdom.
// Phase 4 TODO: Replace with real test router for navigation flow tests.
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// Mock: next/headers
// cookies() and headers() are Server Component APIs that don't
// exist in jsdom. Any module importing them throws without this.
// Phase 4 TODO: Expand with specific cookie values for auth tests.
vi.mock('next/headers', () => ({
  cookies: () => ({
    get: vi.fn(),
    getAll: vi.fn(() => []),
    set: vi.fn(),
    delete: vi.fn(),
    has: vi.fn(),
  }),
  headers: () => new Headers(),
}));

// Mock: per-organisation mail sender lookup (a database RPC). Tests send through Rihlaah's default
// sender unless they mock this module themselves (see tests/unit/lib/email/send-email.test.ts).
vi.mock('@/lib/email/organization-sender', () => ({
  getOrganizationSender: vi.fn(async () => null),
}));
