import { DT_COLORS } from './DemoTravelTheme';

// Classic Material Symbols "flight" glyph (24x24), rotated to climb toward
// the upper right -- a stylized jet silhouette, not a literal trace of the
// reference's plane artwork.
const PLANE_PATH =
  'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2.5 1.5V22l4-1 4 1v-1.5L13 19v-5.5l8 2.5z';

function GoldPlane() {
  return (
    <g transform="translate(40 30) rotate(-20)">
      {/* Motion lines trailing behind the plane, shortest closest to the body. */}
      <line x1="-58" y1="18" x2="-28" y2="18" stroke={DT_COLORS.gold} strokeWidth="3" />
      <line x1="-50" y1="26" x2="-28" y2="26" stroke={DT_COLORS.gold} strokeWidth="3" />
      <line x1="-42" y1="34" x2="-28" y2="34" stroke={DT_COLORS.gold} strokeWidth="3" />
      <path d={PLANE_PATH} fill={DT_COLORS.gold} transform="translate(-12 12) scale(1.7)" />
    </g>
  );
}

const RAY_COUNT = 12;

function SunburstRays({ cx, cy }: { cx: number; cy: number }) {
  const rays = Array.from({ length: RAY_COUNT }, (_, index) => {
    const angle = (index / RAY_COUNT) * Math.PI * 2;
    const length = index % 2 === 0 ? 24 : 15;
    const innerRadius = 26;
    const x1 = cx + Math.cos(angle) * innerRadius;
    const y1 = cy + Math.sin(angle) * innerRadius;
    const x2 = cx + Math.cos(angle) * (innerRadius + length);
    const y2 = cy + Math.sin(angle) * (innerRadius + length);
    return { key: angle, x1, y1, x2, y2 };
  });

  return (
    <>
      {rays.map((ray) => (
        <line
          key={ray.key}
          x1={ray.x1}
          y1={ray.y1}
          x2={ray.x2}
          y2={ray.y2}
          stroke={DT_COLORS.gold}
          strokeWidth="2"
          strokeLinecap="round"
        />
      ))}
    </>
  );
}

// Stylized Kaaba cube: a light-gold roof, two darker-gold side faces and a
// thin kiswah-style band near the top, ringed by a gold sunburst.
function GoldKaaba() {
  const cx = 50;
  const cy = 48;
  return (
    <g>
      <SunburstRays cx={cx} cy={cy} />
      <g transform={`translate(${cx - 22} ${cy - 16})`}>
        <polygon points="22,0 44,9 22,18 0,9" fill={DT_COLORS.gold} />
        <polygon points="0,9 22,18 22,34 0,25" fill={DT_COLORS.goldDark} />
        <polygon points="44,9 22,18 22,34 44,25" fill={DT_COLORS.gold} />
        <polygon points="0,13 22,22 22,25 0,16" fill={DT_COLORS.dark} opacity="0.55" />
        <polygon points="44,13 22,22 22,25 44,16" fill={DT_COLORS.dark} opacity="0.4" />
      </g>
    </g>
  );
}

// Hand-tuned dashed route connecting the plane to the Kaaba: a double S-bend
// down from the plane, a long shallow crossing, a small looping knot, then a
// rise back up to the Kaaba -- mirroring the reference's wandering flight path.
const CONNECTOR_PATH = [
  'M 150 70',
  'C 95 100 78 155 95 195',
  'C 108 222 82 248 88 270',
  'C 94 296 140 300 190 288',
  'C 360 252 520 322 660 300',
  'C 700 294 715 298 725 288',
  'C 705 260 665 262 660 288',
  'C 656 310 695 330 730 324',
  'C 758 319 762 288 738 272',
  'C 820 244 905 272 970 240',
  'C 1070 190 1180 145 1260 112',
  'C 1300 96 1330 88 1350 62',
].join(' ');

function ConnectorPath() {
  return (
    <path
      d={CONNECTOR_PATH}
      fill="none"
      stroke={DT_COLORS.dark}
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeDasharray="1 11"
    />
  );
}

// Decorative gold plane + Kaaba artwork behind the bottom of the success
// content, joined by a dashed looping flight path (card #269 reference).
// Purely ornamental, so it is hidden from assistive tech and never blocks
// clicks on the content above it.
export default function DemoTravelSuccessDecoration() {
  return (
    <svg
      viewBox="0 0 1400 340"
      className="pointer-events-none absolute inset-x-0 top-0 h-full w-full"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <ConnectorPath />
      <GoldPlane />
      <g transform="translate(1280 10)">
        <GoldKaaba />
      </g>
    </svg>
  );
}
