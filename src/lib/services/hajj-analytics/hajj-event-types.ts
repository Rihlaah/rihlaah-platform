// Card #687: the events the public Hajj page records. Keep in step with the CHECK constraint on
// public.hajj_analytics_events (backend) and with .frugal-fable/687/CONTRACT.md.
export const HAJJ_EVENT_TYPES = [
  'page_view',
  'hero_click',
  'faq_open',
  'whatsapp_click',
  'community_link_click',
  'step_view',
  'step_complete',
  'where_am_i',
  'already_registered',
  'step_link_click',
  'form_start',
  'photo_tool_open',
  'photo_added',
  'submit_attempt',
  'submit_error',
  'registration_sent',
] as const;

export type HajjEventType = (typeof HAJJ_EVENT_TYPES)[number];

export const HAJJ_DEVICE_TYPES = ['mobile', 'desktop', 'tablet'] as const;
export type HajjDeviceType = (typeof HAJJ_DEVICE_TYPES)[number];

export const HAJJ_VISITOR_SOURCES = [
  'direct',
  'whatsapp',
  'google',
  'social',
  'website',
  'other',
] as const;
export type HajjVisitorSource = (typeof HAJJ_VISITOR_SOURCES)[number];
