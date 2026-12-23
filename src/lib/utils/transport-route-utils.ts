/**
 * Transport routes are stored as free text of the form "<origin> > <destination>"
 * (see the route generation on the "nieuwe reis" page). Nothing links a route to
 * the accommodation it mentions, so when an accommodation's hotel changes the
 * routes that name the old hotel have to be rewritten by text (card #249).
 */

export interface TransportRouteRow {
  id: string;
  route_name: string;
}

/** Splits on ">" while keeping each separator (with its spacing) as its own part. */
const ROUTE_SEPARATOR_PATTERN = /(\s*>\s*)/;

/**
 * Returns `routeName` with every whole segment equal to `previousHotelName`
 * replaced by `nextHotelName`. Segments are matched exactly (after trimming), so a
 * hotel called "Hilton" never rewrites "Hilton Garden Inn". Unrelated segments and
 * the separators are kept as they were.
 */
export function renameHotelInRoute(
  routeName: string,
  previousHotelName: string,
  nextHotelName: string,
): string {
  const previous = previousHotelName.trim();
  const next = nextHotelName.trim();
  if (!previous || !next || previous === next) {
    return routeName;
  }
  return routeName
    .split(ROUTE_SEPARATOR_PATTERN)
    .map((part) => (part.trim() === previous ? next : part))
    .join('');
}

/** A segment text to replace, and what replaces it. */
export type RouteRename = [previous: string, next: string];

/** The subset of `rows` whose route mentions one of the old texts, already renamed. */
export function renamedTransportRoutes(
  rows: TransportRouteRow[],
  renames: RouteRename[],
): TransportRouteRow[] {
  return rows
    .map((row) => ({
      id: row.id,
      route_name: renames.reduce(
        (routeName, [previous, next]) => renameHotelInRoute(routeName, previous, next),
        row.route_name,
      ),
    }))
    .filter((renamed, index) => renamed.route_name !== rows[index].route_name);
}
