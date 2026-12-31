import { describe, expect, it } from 'vitest';

import {
  organizationDialogConfig,
  withUpdatedOrganizationDialog,
} from '@/lib/booking-settings/organization-dialog-config';
import { withCoverImageUrls, withGalleryImageUrls } from '@/lib/booking-settings/trip-photo-lists';
import { withVideoUrl } from '@/lib/booking-settings/trip-video';

const HEADER = 'https://cdn.test/header.jpg';
const A = 'https://cdn.test/a.jpg';
const VIDEO = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

describe('organizationDialogConfig', () => {
  it('shows the old header image as the only cover photo', () => {
    expect(organizationDialogConfig({ branding_header_image_url: HEADER })).toEqual({
      header_image_urls: [HEADER],
      header_image_url: HEADER,
    });
  });

  it('prefers the saved cover photos', () => {
    const config = { header_image_urls: [A], header_image_url: A };
    expect(
      organizationDialogConfig({ modal_config: config, branding_header_image_url: HEADER }),
    ).toEqual(config);
  });

  it('is empty without settings', () => {
    expect(organizationDialogConfig(null)).toEqual({});
  });
});

describe('withUpdatedOrganizationDialog', () => {
  const legacy = { modal_config: { promotion_label: 'Deal' }, branding_header_image_url: HEADER };

  it('saves the changed cover photos and keeps the header image equal to the first one', () => {
    expect(
      withUpdatedOrganizationDialog(legacy, (config) => withCoverImageUrls(config, [A, HEADER])),
    ).toEqual({
      modal_config: {
        promotion_label: 'Deal',
        header_image_urls: [A, HEADER],
        header_image_url: A,
      },
      branding_header_image_url: A,
    });
  });

  it('clears the header image when the last cover photo is removed', () => {
    const updated = withUpdatedOrganizationDialog(legacy, (config) =>
      withCoverImageUrls(config, []),
    );
    expect(updated.branding_header_image_url).toBeNull();
    expect(organizationDialogConfig(updated).header_image_url).toBeUndefined();
  });

  it('does not turn the old header image into a list when only the video or gallery changes', () => {
    const withVideo = withUpdatedOrganizationDialog(legacy, (config) =>
      withVideoUrl(config, VIDEO),
    );
    expect(
      withUpdatedOrganizationDialog(withVideo, (config) => withGalleryImageUrls(config, [A])),
    ).toEqual({
      modal_config: { promotion_label: 'Deal', video_url: VIDEO, gallery_image_urls: [A] },
      branding_header_image_url: HEADER,
    });
  });
});
