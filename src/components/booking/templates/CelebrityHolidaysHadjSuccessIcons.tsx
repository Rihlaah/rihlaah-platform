import { CHH_COLORS } from './CelebrityHolidaysHadjTheme';

// lucide-react 1.x ships no brand icons, so TikTok/Instagram/Facebook are
// hand-drawn here. Hrefs match the real celebrityhajj.nl social profiles
// already used in CelebrityHolidaysHadjFooter.tsx (spec §6); the Facebook glyph reuses
// that same path, just recolored for the dark tile background.
const TIKTOK_NOTE_PATH =
  'M19.6 6.9a4.8 4.8 0 0 1-3.5-1.6v6.9a5.6 5.6 0 1 1-5.6-5.6c.2 0 .5 0 .7.1v2.9a2.7 2.7 0 1 0 1.9 2.6V2h2.9a4.8 4.8 0 0 0 3.6 4.6v2.9z';
const FACEBOOK_F_PATH =
  'M13.4 21v-8.2h2.8l.4-3.2h-3.2V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.2H10V21h3.4z';

function TikTokGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path d={TIKTOK_NOTE_PATH} fill="#25F4EE" transform="translate(-0.9 0.9)" />
      <path d={TIKTOK_NOTE_PATH} fill="#FE2C55" transform="translate(0.9 -0.9)" />
      <path d={TIKTOK_NOTE_PATH} fill="#FFFFFF" />
    </svg>
  );
}

function InstagramGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="1.8"
      className="h-6 w-6"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="0.9" fill="#FFFFFF" stroke="none" />
    </svg>
  );
}

function FacebookGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="#FFFFFF" className="h-6 w-6" aria-hidden="true">
      <path d={FACEBOOK_F_PATH} />
    </svg>
  );
}

interface SuccessSocialLink {
  label: string;
  href: string;
  icon: React.ReactNode;
}

const SUCCESS_SOCIAL_LINKS: SuccessSocialLink[] = [
  {
    label: 'TikTok',
    href: 'https://www.tiktok.com/@celebrityhajj',
    icon: <TikTokGlyph />,
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/celebrityhajj/',
    icon: <InstagramGlyph />,
  },
  {
    label: 'Facebook',
    href: 'https://www.facebook.com/umrah.mekka',
    icon: <FacebookGlyph />,
  },
];

// Black rounded-square tiles with a white/brand-colored glyph, 15px apart --
// the reference's social row under "Volg ons in de tussentijd op".
export default function CelebrityHolidaysHadjSuccessSocialIcons() {
  return (
    <div className="flex items-center justify-center gap-[15px]">
      {SUCCESS_SOCIAL_LINKS.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={link.label}
          className="flex h-14 w-14 items-center justify-center rounded-[12px] transition-transform duration-200 hover:-translate-y-0.5"
          style={{ backgroundColor: CHH_COLORS.dark }}
        >
          {link.icon}
        </a>
      ))}
    </div>
  );
}
