export const UNKNOWN_BUILD = 'local';
const BUILD_LENGTH = 7;

export interface BuildInfo {
  version: string;
  build: string;
}

interface BuildInfoSources {
  version: string;
  vercelSha?: string;
  gitSha?: string;
}

function shortSha(sha: string | undefined): string | null {
  const trimmed = sha?.trim();
  return trimmed ? trimmed.slice(0, BUILD_LENGTH) : null;
}

/** Vercel's commit SHA wins, then the local git SHA, then a fixed marker. */
export function resolveBuildInfo({ version, vercelSha, gitSha }: BuildInfoSources): BuildInfo {
  return { version, build: shortSha(vercelSha) ?? shortSha(gitSha) ?? UNKNOWN_BUILD };
}

export function formatBuildInfo({ version, build }: BuildInfo): string {
  return `Versie ${version} · build ${build}`;
}
