/**
 * Default branding and organization info for public pages
 * Used when organization data cannot be retrieved
 */
export const DEFAULT_BRANDING = {
  branding_header_background_color: '#f3efe9',
  branding_background_color: '#f3efe9',
  branding_button_color: '#b38944',
  branding_primary_color: '#b38944',
  branding_logo_url: '/logos/Rihlah logo_met ondertitel_v4.png',
};

// The public marketing site — the only Rihlaah address a booking-host visitor
// may be sent to. Kept apart from DEFAULT_ORG_INFO so a page that falls back to
// an unknown organization stays website-less.
export const RIHLAAH_WEBSITE_URL = 'https://rihlaah.com';

export const DEFAULT_ORG_INFO = {
  company_name: 'Rihlaah',
  website: null,
  email: null,
  phone: null,
};
