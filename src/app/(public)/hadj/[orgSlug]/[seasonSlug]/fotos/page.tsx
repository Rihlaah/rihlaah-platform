import {
  type HajjRouteParams,
  requirePublicHajjSeason,
} from '@/lib/services/hajj/require-public-season';
import { PAGE_CONTAINER } from '@/lib/utils/hajj-landing-styles';
import HajjPhotoToolSuite from '@/components/hajj/photo-tool/HajjPhotoToolSuite';

import type { Metadata } from 'next';

interface HajjPhotosPageProps {
  params: Promise<HajjRouteParams>;
}

export const metadata: Metadata = { title: 'Foto’s klaarmaken voor Nusuk' };

const BACK_TO_STEP_HASH = '#stap-2-documenten-klaarzetten';

// The photo tool on its own page (also reachable from guide step 2). The tool
// prints the privacy line itself, so this page does not repeat it.
export default async function HajjPhotosPage({ params }: HajjPhotosPageProps) {
  const view = await requirePublicHajjSeason(params);
  return (
    <main className={`${PAGE_CONTAINER} max-w-[900px] py-10 md:py-14`}>
      <a
        href={`${view.basePath}${BACK_TO_STEP_HASH}`}
        className="text-sm font-medium text-[var(--hajj-ink)] underline"
      >
        ← Terug naar stap 2 van de inschrijving
      </a>
      <h1 className="mt-4 text-[32px] leading-tight font-bold text-[var(--hajj-ink)] md:text-5xl">
        Foto’s klaarmaken voor Nusuk
      </h1>
      <p className="mt-3 mb-8 max-w-[640px] text-base leading-relaxed md:text-lg">
        Nusuk accepteert alleen foto’s in een vaste vorm. Kies uw foto, zet hem in het juiste
        formaat en bewaar het bestand om op Nusuk te uploaden.
      </p>
      <HajjPhotoToolSuite />
    </main>
  );
}
