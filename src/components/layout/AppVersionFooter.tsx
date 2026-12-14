'use client';

import { useTranslations } from 'next-intl';

import { formatBuildInfo } from '@/lib/build-info-text';
import { useAppLocale } from '@/hooks/useAppLocale';

const version = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
const build = process.env.NEXT_PUBLIC_APP_BUILD ?? '';

export default function AppVersionFooter() {
  const translate = useTranslations('common');
  const locale = useAppLocale();
  return (
    <footer data-app-version-footer className="text-muted-text mt-8 pb-4 text-center text-xs">
      {formatBuildInfo({ version, build }, translate, locale)}
    </footer>
  );
}
