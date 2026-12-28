// Card #843: the page with the recorded webinars of a Hajj season, on the organization's own
// website. An entry shows the "Webinar terugkijken" button in the hero of that season's page.
interface HajjWebinarPage {
  orgSlug: string;
  seasonSlug: string;
  url: string;
}

const HAJJ_WEBINAR_PAGES: readonly HajjWebinarPage[] = [
  {
    orgSlug: 'celebrity-hajj',
    seasonSlug: 'hadj-2027',
    url: 'https://celebrityhajj.nl/webinars/',
  },
];

export function findWebinarPageUrl(orgSlug: string, seasonSlug: string): string | null {
  const page = HAJJ_WEBINAR_PAGES.find(
    (candidate) => candidate.orgSlug === orgSlug && candidate.seasonSlug === seasonSlug,
  );
  return page?.url ?? null;
}
