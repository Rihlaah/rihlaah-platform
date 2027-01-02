/** The "Medewerkers" pages (card #869) and the redirects of their former address. */

export const STAFF_LIST_PATH = '/dashboard/organisator/medewerkers';
export const NEW_STAFF_PATH = `${STAFF_LIST_PATH}/nieuw`;

const FORMER_STAFF_LIST_PATH = '/dashboard/organisator/begeleiders';

export function staffPageRedirects() {
  return [
    {
      source: `${FORMER_STAFF_LIST_PATH}/:path*`,
      destination: `${STAFF_LIST_PATH}/:path*`,
      permanent: true,
    },
  ];
}
