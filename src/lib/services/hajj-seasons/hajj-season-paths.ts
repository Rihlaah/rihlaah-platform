import { HAJJ_DASHBOARD_LIST_PATH } from '@/lib/utils/hajj-dashboard-paths';

// Card #683: the pages of the season management, free of server-only imports.

export const HAJJ_SEASONS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/seizoenen`;
export const HAJJ_NEW_SEASON_PATH = `${HAJJ_SEASONS_PATH}/nieuw`;

export function hajjSeasonEditPath(seasonId: string): string {
  return `${HAJJ_SEASONS_PATH}/${encodeURIComponent(seasonId)}`;
}

export function hajjSeasonPackagesPath(seasonId: string): string {
  return `${hajjSeasonEditPath(seasonId)}/pakketten`;
}
