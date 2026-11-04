import { formatBuildInfo } from '@/lib/build-info';

const version = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
const build = process.env.NEXT_PUBLIC_APP_BUILD ?? '';

export default function AppVersionFooter() {
  return (
    <footer
      data-app-version-footer
      className="mt-8 pb-4 text-center text-xs text-gray-600 dark:text-gray-400"
    >
      {formatBuildInfo({ version, build })}
    </footer>
  );
}
