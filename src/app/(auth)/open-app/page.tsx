import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';

import OpenAppPage from './OpenAppPage';

import type { Metadata } from 'next';

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations('auth.openApp');
  return { title: translate('title'), robots: { index: false, follow: false } };
}

export default async function Page() {
  const host = (await headers()).get('host') ?? '';
  return <OpenAppPage host={host} />;
}
