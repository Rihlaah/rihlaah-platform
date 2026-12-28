import Link from 'next/link';

import { ArrowLeft } from 'lucide-react';

import { type HajjWebinar, webinarHeading } from '@/lib/services/hajj/season-webinars';
import { FOCUS_RING, PANEL_CARD, TAP_TARGET } from '@/lib/utils/hajj-guide-styles';
import {
  CARD_TITLE_SECTION,
  HERO_TITLE,
  LANDING_PADDING,
  PAGE_CONTAINER,
} from '@/lib/utils/hajj-landing-styles';

import WebinarVideo from './WebinarVideo';

interface HajjWebinarsPageProps {
  webinars: HajjWebinar[];
  seasonPath: string;
}

// The recorded webinars of a season below each other. Renders inside HajjPageShell.
export default function HajjWebinarsPage({ webinars, seasonPath }: HajjWebinarsPageProps) {
  return (
    <main className={`${PAGE_CONTAINER} ${LANDING_PADDING} pt-8 md:pt-10`}>
      <div className={`${PANEL_CARD} mx-auto max-w-5xl`}>
        <Link
          href={seasonPath}
          className={`${TAP_TARGET} ${FOCUS_RING} inline-flex items-center gap-2 text-base font-medium text-[var(--hajj-ink)] underline-offset-4 hover:underline`}
        >
          <ArrowLeft aria-hidden="true" className="h-5 w-5 shrink-0" />
          Terug naar de hadj-pagina
        </Link>
        <h1 className={`mt-4 ${HERO_TITLE}`}>Webinars</h1>
        <div className="mt-8 flex flex-col gap-12">
          {webinars.map((webinar) => (
            <WebinarSection key={webinar.videoUrl} webinar={webinar} />
          ))}
        </div>
      </div>
    </main>
  );
}

function WebinarSection({ webinar }: { webinar: HajjWebinar }) {
  const heading = webinarHeading(webinar);
  return (
    <section>
      <h2 className={`mb-4 ${CARD_TITLE_SECTION}`}>{heading}</h2>
      <WebinarVideo videoUrl={webinar.videoUrl} label={heading} />
    </section>
  );
}
