// Demo Travel checkout template: the logo mark of the demotravel.nl site.
type MarkProps = { className: string; width: number; height: number };

const ARCH_PATH = 'M 62 152 L 62 96 A 38 38 0 0 1 138 96 L 138 152 Z';

/** The Kaaba part of the logo: arch, cube, gold band and door. Colours come from the logo__ classes. */
function KaabaShapes() {
  return (
    <>
      <path className="logo__arch" d={ARCH_PATH} />
      <rect className="logo__cube" x="82" y="112" width="36" height="32" />
      <rect className="logo__gold" x="82" y="122" width="36" height="7" />
      <rect className="logo__door" x="97" y="122" width="6" height="7" />
    </>
  );
}

/** The full mark of the header: arch, dashed route with arrow head, crescent moon, star and Kaaba. */
export function DemoTravelsBrandMark({ className, width, height }: MarkProps) {
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="30 28 112 128"
      aria-hidden="true"
      focusable="false"
    >
      <path className="logo__arch" d={ARCH_PATH} />
      <path className="logo__route" d="M 40 62 Q 90 55 100 118" />
      <path className="logo__arrow" d="M 37 56 L 46 60 L 41 68 Z" />
      <circle className="logo__gold" cx="122" cy="54" r="14" />
      <circle className="logo__cutout" cx="128" cy="49" r="11.5" />
      <polygon
        className="logo__gold"
        points="106,40 108.4,46.4 115,46.8 109.8,51 111.6,57.6 106,53.8 100.4,57.6 102.2,51 97,46.8 103.6,46.4"
      />
      <rect className="logo__cube" x="82" y="112" width="36" height="32" />
      <rect className="logo__gold" x="82" y="122" width="36" height="7" />
      <rect className="logo__door" x="97" y="122" width="6" height="7" />
    </svg>
  );
}

/** The reduced mark of the footer: the Kaaba under its arch. */
export function DemoTravelsFooterMark({ className, width, height }: MarkProps) {
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="30 28 112 128"
      aria-hidden="true"
      focusable="false"
    >
      <KaabaShapes />
    </svg>
  );
}
