export const UNKNOWN_BUILD = 'local';
const BUILD_LENGTH = 7;

/** The pre-release suffix of a deployed branch; every other branch has none. */
export type ReleaseChannel = 'dev' | 'rc';

const BRANCH_CHANNELS = new Map<string, ReleaseChannel>([
  ['develop', 'dev'],
  ['staging', 'rc'],
]);

export interface BuildInfo {
  version: string;
  /** The version with its channel, e.g. `1.5.0-dev`; the git tag has the number. */
  versionLabel: string;
  build: string;
}

interface BuildInfoSources {
  version: string;
  vercelSha?: string;
  gitSha?: string;
  gitBranch?: string;
}

function shortSha(sha: string | undefined): string | null {
  const trimmed = sha?.trim();
  return trimmed ? trimmed.slice(0, BUILD_LENGTH) : null;
}

/** The channel of the branch Vercel builds; null for production, previews and local builds. */
export function releaseChannel(gitBranch: string | undefined): ReleaseChannel | null {
  return BRANCH_CHANNELS.get(gitBranch ?? '') ?? null;
}

function labelVersion(version: string, channel: ReleaseChannel | null): string {
  return channel ? `${version}-${channel}` : version;
}

/** Vercel's commit SHA wins, then the local git SHA, then a fixed marker. */
export function resolveBuildInfo(sources: BuildInfoSources): BuildInfo {
  const { version, vercelSha, gitSha, gitBranch } = sources;
  return {
    version,
    versionLabel: labelVersion(version, releaseChannel(gitBranch)),
    build: shortSha(vercelSha) ?? shortSha(gitSha) ?? UNKNOWN_BUILD,
  };
}
