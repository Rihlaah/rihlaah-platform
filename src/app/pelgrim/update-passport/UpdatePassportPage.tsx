import { cache } from 'react';
import { cookies } from 'next/headers';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';

import { privateLinkTokenOf } from '@/lib/private-link/link-cookie';
import { privateLinkMetadata } from '@/lib/private-link/private-link-metadata';
import { PASSPORT_UPDATE_LINK } from '@/lib/private-link/private-link-pages';
import {
  classifyPassportUpdateToken,
  findPassportUpdateTokenByToken,
} from '@/lib/repositories/passport/passport-update-token-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import UpdatePassportForm from './UpdatePassportForm';

import type { Settings } from '@/app/booking/complete-profile/ProfileFormFields';
import type { Translate } from '@/lib/i18n/translate';
import type {
  PassportUpdateTokenState,
  PassportUpdateTokenWithPilgrim,
} from '@/lib/repositories/passport/passport-update-token-repository';
import type { Metadata } from 'next';

/**
 * Public landing page for the passport-update link mailed to a pilgrim whose
 * passport expires too soon for a booked trip (card #250). The 48-hex token of
 * the link is the only credential — there is no session here. src/proxy.ts
 * moves it from the address into a cookie before the page renders.
 */

interface PageProps {
  searchParams: Promise<{ link?: string | string[] }>;
}

interface OrgSettingsRecord {
  branding_primary_color: string | null;
  branding_button_color: string | null;
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
}

interface OrganizationInfo {
  company_name: string | null;
  email: string | null;
  phone: string | null;
}

interface PageBranding {
  settings: Settings;
  organization: OrganizationInfo;
}

interface ErrorPageContent {
  title: string;
  message: string;
}

const ORG_SETTINGS_SELECT =
  'branding_primary_color, branding_button_color, branding_background_color, ' +
  'branding_header_background_color, branding_logo_url, branding_secondary_color';

const DEFAULT_SECONDARY_COLOR = '#ffffff';

// The sentences of a link that cannot be used (card #703: in the language of the visitor).
type DeadLinkKind = 'invalidLink' | Exclude<PassportUpdateTokenState, 'live'>;

const DEAD_LINK_KIND_BY_STATE: Record<Exclude<PassportUpdateTokenState, 'live'>, DeadLinkKind> = {
  revoked: 'revoked',
  used: 'used',
  expired: 'expired',
};

function deadLinkContent(translate: Translate, kind: DeadLinkKind): ErrorPageContent {
  return { title: translate(`${kind}.title`), message: translate(`${kind}.message`) };
}

// --- Branding ---

function resolveColor(value: string | null | undefined, fallback: string): string {
  return value || fallback;
}

function buildSettings(orgSettings: OrgSettingsRecord | null): Settings {
  const primaryColor = resolveColor(
    orgSettings?.branding_primary_color,
    DEFAULT_BRANDING.branding_primary_color,
  );

  return {
    primaryColor,
    buttonColor: resolveColor(orgSettings?.branding_button_color, primaryColor),
    backgroundColor: resolveColor(
      orgSettings?.branding_background_color,
      DEFAULT_BRANDING.branding_background_color,
    ),
    headerBackgroundColor: resolveColor(
      orgSettings?.branding_header_background_color,
      DEFAULT_BRANDING.branding_header_background_color,
    ),
    logoUrl: resolveColor(orgSettings?.branding_logo_url, DEFAULT_BRANDING.branding_logo_url),
    secondaryColor: resolveColor(orgSettings?.branding_secondary_color, DEFAULT_SECONDARY_COLOR),
  };
}

function toLayoutSettings(settings: Settings) {
  return {
    branding_primary_color: settings.buttonColor,
    branding_header_background_color: settings.headerBackgroundColor,
    branding_background_color: settings.backgroundColor,
    branding_logo_url: settings.logoUrl,
  };
}

async function loadBranding(organizationId: string | null): Promise<PageBranding> {
  if (!organizationId) {
    return { settings: buildSettings(null), organization: DEFAULT_ORG_INFO };
  }

  const supabase = getSupabaseAdmin();
  const [orgResult, settingsResult] = await Promise.all([
    supabase
      .from('organizations')
      .select('company_name, email, phone')
      .eq('id', organizationId)
      .maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(ORG_SETTINGS_SELECT)
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);

  return {
    settings: buildSettings(settingsResult.data as OrgSettingsRecord | null),
    organization: (orgResult.data as OrganizationInfo | null) ?? DEFAULT_ORG_INFO,
  };
}

// --- Rendering ---

function ErrorPage({ title, message }: ErrorPageContent) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center md:py-12">
      <h1 className="mb-4 text-3xl font-bold text-gray-900 md:mb-6 md:text-5xl">{title}</h1>
      <p className="mx-auto mb-8 max-w-xl text-lg leading-relaxed text-gray-600">{message}</p>
      <div className="relative h-64 w-full max-w-md md:h-80">
        <Image
          src="/illustrations/404-PageNotFound.png"
          alt={title}
          fill
          className="object-contain"
          priority
        />
      </div>
    </div>
  );
}

async function renderErrorPage(kind: DeadLinkKind, organizationId: string | null = null) {
  const branding = await loadBranding(organizationId);
  const content = deadLinkContent(await getTranslations('public.passportUpdate'), kind);

  return (
    <PublicPageLayout
      settings={toLayoutSettings(branding.settings)}
      organization={branding.organization}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
      showLanguageSwitcher
    >
      <ErrorPage title={content.title} message={content.message} />
    </PublicPageLayout>
  );
}

function pilgrimDisplayName(record: PassportUpdateTokenWithPilgrim): string {
  return `${record.pilgrim.first_name ?? ''} ${record.pilgrim.last_name ?? ''}`.trim();
}

async function renderUpdateForm(record: PassportUpdateTokenWithPilgrim, token: string) {
  const branding = await loadBranding(record.pilgrim.organization_id);

  return (
    <PublicPageLayout
      settings={toLayoutSettings(branding.settings)}
      organization={branding.organization}
      maxWidth="max-w-3xl"
      showLanguageSwitcher
    >
      <UpdatePassportForm
        token={token}
        pilgrimName={pilgrimDisplayName(record)}
        settings={branding.settings}
      />
    </PublicPageLayout>
  );
}

async function tokenOfLink(searchParams: PageProps['searchParams']): Promise<string | null> {
  const [{ link }, cookieStore] = await Promise.all([searchParams, cookies()]);
  return privateLinkTokenOf(PASSPORT_UPDATE_LINK, link, (name) => cookieStore.get(name)?.value);
}

// The title and the page share one lookup per request.
const findRecord = cache(findPassportUpdateTokenByToken);

export function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return privateLinkMetadata(async () => {
    const token = await tokenOfLink(searchParams);
    const record = token ? await findRecord(token) : null;
    return record?.pilgrim.organization_id;
  });
}

export default async function UpdatePassportPage({ searchParams }: PageProps) {
  const token = await tokenOfLink(searchParams);

  if (!token) {
    return renderErrorPage('invalidLink');
  }

  const record = await findRecord(token);

  if (!record) {
    return renderErrorPage('invalidLink');
  }

  const state = classifyPassportUpdateToken(record);

  if (state !== 'live') {
    return renderErrorPage(DEAD_LINK_KIND_BY_STATE[state], record.pilgrim.organization_id);
  }

  return renderUpdateForm(record, token);
}
