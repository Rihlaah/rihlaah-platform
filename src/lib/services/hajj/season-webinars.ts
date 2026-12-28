// Card #843: the recorded webinars of a Hajj season. A temporary list in the code: an entry shows
// the "Webinar bekijken" button on that season's page and puts the video on its webinar page.
export interface HajjWebinar {
  orgSlug: string;
  seasonSlug: string;
  title: string;
  // yyyy-mm-dd
  date: string;
  // A public MP4 (H.264/AAC, fast start). Not a signed URL: those expire.
  videoUrl: string;
}

// The public bucket of the production project, for every environment. The project's own host and
// not api.rihlaah.com: the Content-Security-Policy allows *.supabase.co everywhere.
const WEBINAR_BUCKET_URL =
  'https://wtukjbzgkimqfrotrneg.supabase.co/storage/v1/object/public/webinars';

const HAJJ_WEBINARS: readonly HajjWebinar[] = [
  {
    orgSlug: 'celebrity-hajj',
    seasonSlug: 'hadj-2027',
    title: 'Webinar hadj 2027',
    date: '2026-12-27',
    videoUrl: `${WEBINAR_BUCKET_URL}/celebrity-hajj/webinar-hadj-2027-2026-12-27.mp4`,
  },
];

/** The webinars of one season of one organization, newest first. */
export function findSeasonWebinars(
  orgSlug: string,
  seasonSlug: string,
  webinars: readonly HajjWebinar[] = HAJJ_WEBINARS,
): HajjWebinar[] {
  return webinars
    .filter((webinar) => webinar.orgSlug === orgSlug && webinar.seasonSlug === seasonSlug)
    .sort((first, second) => second.date.localeCompare(first.date));
}

/** "Webinar hadj 2027 - 27-12-2026" */
export function webinarHeading({ title, date }: Pick<HajjWebinar, 'title' | 'date'>): string {
  const [year, month, day] = date.split('-');
  return `${title} - ${day}-${month}-${year}`;
}

export function webinarsPath(seasonBasePath: string): string {
  return `${seasonBasePath}/webinars`;
}
