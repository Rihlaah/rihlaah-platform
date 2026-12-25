// Card #768: what the page's own calls and the public routes agree on. Client safe.

export const HAJJ_PACKAGE_API = '/api/public/hajj/package';

// The route paths do not name the organization and the page sends no Referer, so the call says
// which organization's page it came from. It only decides the language of the answer.
export const HAJJ_ORGANIZATION_HEADER = 'x-hajj-organization';

/** The personal package page below a season's public base path (hajjPublicBasePath). */
export function hajjPackagePagePath(seasonBasePath: string): string {
  return `${seasonBasePath}/pakket`;
}
