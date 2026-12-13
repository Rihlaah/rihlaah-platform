// Card #684: the chaos fault hook is only ever on for non-production projects.

const PRODUCTION_PROJECT_REF = 'wtukjbzgkimqfrotrneg';
const NON_PRODUCTION_HOSTS = [
  'xrbciziqiuxjadendhdg', // develop project ref
  'wuvoglhagtozifrocfwy', // staging project ref
  'kong',
  '127.0.0.1',
  'localhost',
];

export type ChaosEnv = Readonly<Record<string, string | undefined>>;

function parseHostname(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isAllowedHost(hostname: string): boolean {
  if (hostname.includes(PRODUCTION_PROJECT_REF)) {
    return false;
  }
  return NON_PRODUCTION_HOSTS.some(
    (allowed) => hostname === allowed || hostname.startsWith(`${allowed}.`),
  );
}

export function isChaosEnabled(env: ChaosEnv = process.env): boolean {
  if (env.CHAOS_FAULTS_ENABLED !== 'true' || env.VERCEL_ENV === 'production') {
    return false;
  }
  const hostname = parseHostname(env.NEXT_PUBLIC_SUPABASE_URL);
  return hostname !== null && isAllowedHost(hostname);
}
