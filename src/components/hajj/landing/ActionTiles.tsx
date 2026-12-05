import { GENERAL_QUESTION_MESSAGE, whatsappLink } from '@/lib/services/hajj/hajj-step-text';
import { CARD_SHADOW } from '@/lib/utils/hajj-landing-styles';

import type { PublicHajjSeasonView } from '@/lib/types/hajj';
import type { ReactNode } from 'react';

interface Tile {
  key: string;
  title: string;
  text: string;
  href: string;
  isExternal: boolean;
  icon: ReactNode;
}

function buildTiles(view: PublicHajjSeasonView): Tile[] {
  const { season, registrationState, basePath } = view;
  const tiles: Tile[] = [];
  if (registrationState === 'open') {
    tiles.push({
      key: 'register',
      title: 'Aanmelden',
      text: 'Meld u gratis vooraan voor alle personen die meegaan.',
      href: `${basePath}/aanmelden`,
      isExternal: false,
      icon: <TileIcon path="M12 5v14M5 12h14" />,
    });
  }
  if (season.communityUrl) {
    tiles.push({
      key: 'community',
      title: 'WhatsApp-community',
      text: 'Blijf op de hoogte en stel uw vraag aan andere deelnemers.',
      href: season.communityUrl,
      isExternal: true,
      icon: <TileIcon path="M16 11a4 4 0 1 0-8 0M4 20a8 8 0 0 1 16 0" />,
    });
  }
  const question = whatsappLink(season.whatsappNumber, GENERAL_QUESTION_MESSAGE);
  if (question) {
    tiles.push({
      key: 'whatsapp',
      title: 'Vraag via WhatsApp',
      text: 'Stel uw vraag direct aan ons team.',
      href: question,
      isExternal: true,
      icon: <TileIcon path="M4 5h16v11H9l-5 4z" />,
    });
  }
  return tiles;
}

function TileIcon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-7 w-7"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

// Three tiles, each hidden when its value is empty: never a placeholder.
export default function ActionTiles({ view }: { view: PublicHajjSeasonView }) {
  const tiles = buildTiles(view);
  if (tiles.length === 0) {
    return null;
  }
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {tiles.map((tile) => (
        <li key={tile.key}>
          <a
            href={tile.href}
            {...(tile.isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className={`flex h-full min-h-11 flex-col gap-3 rounded-[20px] bg-white p-5 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 md:p-6 ${CARD_SHADOW}`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--hajj-accent)] text-[var(--hajj-accent-text)]">
              {tile.icon}
            </span>
            <span className="text-xl font-bold text-[var(--hajj-ink)]">{tile.title}</span>
            <span className="text-[15px] leading-snug">{tile.text}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
