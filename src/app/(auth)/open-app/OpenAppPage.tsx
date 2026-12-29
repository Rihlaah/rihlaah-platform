import { useTranslations } from 'next-intl';

import { buildAppLoginLink } from '@/lib/activation/activation-app-link';
import { ANDROID_PLAY_STORE_URL, IOS_APP_STORE_URL } from '@/lib/app-links/store-links';
import Logo from '@/components/layout/Logo';

const STORE_LINK_CLASS =
  'rounded-md border border-gray-300 px-4 py-3 text-center text-sm font-medium text-gray-800 transition-colors hover:bg-gray-50 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none';

function StoreLinks() {
  const translate = useTranslations('auth.openApp');
  return (
    <div className="mt-10">
      <p className="mb-4 text-center text-sm text-gray-600">{translate('noApp')}</p>
      <div className="grid grid-cols-2 gap-3">
        <a href={IOS_APP_STORE_URL} className={STORE_LINK_CLASS}>
          App Store
        </a>
        <a href={ANDROID_PLAY_STORE_URL} className={STORE_LINK_CLASS}>
          Google Play
        </a>
      </div>
    </div>
  );
}

// Card #822: the button of the app mails lands here, because mail programs drop links like
// rihlaah://. The app opens on a tap, never by a redirect: iOS refuses a custom scheme without one.
export default function OpenAppPage({ host }: { host: string }) {
  const translate = useTranslations('auth.openApp');
  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-2xl font-bold text-gray-800">{translate('title')}</h1>
          <p className="text-sm text-gray-600">{translate('intro')}</p>
        </div>
        <a
          href={buildAppLoginLink(host)}
          className="block w-full rounded-md bg-yellow-400 px-4 py-3 text-center font-bold text-gray-800 transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none"
        >
          {translate('openApp')}
        </a>
        <StoreLinks />
      </div>
    </main>
  );
}
