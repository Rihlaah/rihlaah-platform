// Card #667: which deployment this code runs in, for the Sentry `environment`
// and the PostHog `environment` super property. Staging and production share
// one PostHog project (the free plan allows one), so every event and
// recording must carry it.
//
// The browser knows its host, which is the most reliable signal. The build
// knows the Vercel environment and branch: production is the promoted
// deployment, staging is a preview deployment of the `staging` branch.

export type DeployEnvironment = 'prod' | 'staging' | 'develop' | 'preview' | 'development';

const HOST_ENVIRONMENTS: Record<string, DeployEnvironment> = {
  'app.rihlaah.com': 'prod',
  'staging.app.rihlaah.com': 'staging',
  'book.rihlaah.com': 'prod',
  'staging.book.rihlaah.com': 'staging',
  'test.book.rihlaah.com': 'develop',
};

const BRANCH_ENVIRONMENTS: Record<string, DeployEnvironment> = {
  staging: 'staging',
  develop: 'develop',
};

export interface DeployEnvironmentSources {
  hostname?: string | null;
  vercelEnv?: string | null;
  gitBranch?: string | null;
}

function environmentFromBuild(vercelEnv?: string | null, gitBranch?: string | null) {
  if (vercelEnv === 'production') {
    return 'prod';
  }
  const branchEnvironment = gitBranch ? BRANCH_ENVIRONMENTS[gitBranch] : undefined;
  if (branchEnvironment) {
    return branchEnvironment;
  }
  return vercelEnv === 'preview' ? 'preview' : 'development';
}

/**
 * The host decides when it is a known app or booking host, else the Vercel
 * build (organization custom domains: production => prod, branch staging).
 */
export function resolveDeployEnvironment(sources: DeployEnvironmentSources): DeployEnvironment {
  const hostEnvironment = sources.hostname
    ? HOST_ENVIRONMENTS[sources.hostname.toLowerCase()]
    : undefined;
  return hostEnvironment ?? environmentFromBuild(sources.vercelEnv, sources.gitBranch);
}

function releaseName(versionLabel: string | undefined, build: string | undefined): string {
  const base = `rihlaah-platform@${versionLabel ?? 'unknown'}`;
  return build ? `${base}+${build}` : base;
}

/**
 * The Sentry release name of this build, the only place that makes it: browser,
 * server and edge use it, and a source-map upload (#669) must use it too.
 */
export function currentReleaseName(): string {
  return releaseName(process.env.NEXT_PUBLIC_APP_VERSION_LABEL, process.env.NEXT_PUBLIC_APP_BUILD);
}
