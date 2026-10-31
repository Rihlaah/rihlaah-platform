import { formatBuildInfo } from '@/lib/build-info';

const version = process.env.NEXT_PUBLIC_APP_VERSION ?? '';
const build = process.env.NEXT_PUBLIC_APP_BUILD ?? '';

export default function AppVersionFooter() {
  return (
    <footer data-app-version-footer className="text-muted-text mt-8 pb-4 text-center text-xs">
      {formatBuildInfo({ version, build })}
    </footer>
  );
}
