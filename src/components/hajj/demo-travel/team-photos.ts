// Guide photos that belong to Demo Travel only. Another company without photos gets the silhouette.

export type GuidePhotos = Readonly<Record<string, string>>;

export const DEMO_TRAVEL_GUIDE_PHOTOS: GuidePhotos = {
  'Youssef Amrani': '/images/hajj-team/youssef-amrani.jpg',
  'Ibrahim Haddad': '/images/hajj-team/ibrahim-haddad.jpg',
  'Samira Bouzid': '/images/hajj-team/samira-bouzid.jpg',
};

const DEMO_TRAVEL_ORG_SLUGS = ['umrah-travel', 'demo-travel-reverse-proxy'];

export function guidePhotosForOrganization(orgSlug: string): GuidePhotos | undefined {
  return DEMO_TRAVEL_ORG_SLUGS.includes(orgSlug) ? DEMO_TRAVEL_GUIDE_PHOTOS : undefined;
}
