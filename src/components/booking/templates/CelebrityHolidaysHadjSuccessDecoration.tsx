import { CHH_COLORS } from './CelebrityHolidaysHadjTheme';

// Same flat jet-silhouette path as the "Vertrekdatum" flight-card date pill
// (CelebrityHolidaysHadjUi.tsx's GoldPlanePill, "outbound" direction) -- reused here at
// a larger scale instead of duplicating a second plane icon shape.
const PLANE_PATH =
  'M27.714 0.608791L27.6538 0.555284C27.134 0.191472 26.3938 0 25.5145 0C24.1167 0 22.6691 0.474014 22.0162 0.91863L16.8709 4.43162L6.84059 6.56207C6.75279 6.5812 6.67128 6.61558 6.59686 6.66621C6.40212 6.80114 6.28982 7.03072 6.30265 7.26652C6.32271 7.60514 6.58146 7.8743 6.91533 7.90533L11.1571 8.33245L7.0225 11.1548C5.79146 10.5897 4.6228 10.0415 3.54777 9.52678C1.88176 8.72822 0.794138 8.58769 0.283028 9.09904C-0.24908 9.63145 0.0976222 10.5411 0.287461 10.8185L4.27026 15.9821C4.40426 16.1778 4.55817 16.2899 4.74288 16.3236C5.04945 16.3763 5.31566 16.1927 5.59307 15.9961L6.60152 15.3013L12.2039 12.5809L11.384 15.509C11.2941 15.8335 11.4511 16.1703 11.7577 16.3117C11.8448 16.3519 11.9428 16.3729 12.0397 16.3729C12.178 16.3729 12.3104 16.3318 12.4257 16.2547C12.5002 16.2047 12.5599 16.1422 12.6097 16.0665L15.8154 11.1947L17.7763 8.90041L26.4719 2.96393C26.605 2.87356 26.7348 2.79019 26.8651 2.70611C27.1649 2.51488 27.4484 2.33344 27.6525 2.1275C28.0919 1.68965 28.1171 1.20094 27.714 0.608791Z';

function GoldPlane() {
  return (
    <g transform="translate(40 30) rotate(-18)">
      {/* Motion lines trailing behind the plane, shortest closest to the body. */}
      <line x1="-58" y1="10" x2="-24" y2="10" stroke={CHH_COLORS.gold} strokeWidth="3" />
      <line x1="-50" y1="17" x2="-24" y2="17" stroke={CHH_COLORS.gold} strokeWidth="3" />
      <line x1="-42" y1="24" x2="-24" y2="24" stroke={CHH_COLORS.gold} strokeWidth="3" />
      <path d={PLANE_PATH} fill={CHH_COLORS.gold} transform="translate(-14 -8) scale(2.1)" />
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
          stroke={CHH_COLORS.gold}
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
        <polygon points="22,0 44,9 22,18 0,9" fill={CHH_COLORS.gold} />
        <polygon points="0,9 22,18 22,34 0,25" fill={CHH_COLORS.goldDark} />
        <polygon points="44,9 22,18 22,34 44,25" fill={CHH_COLORS.gold} />
        <polygon points="0,13 22,22 22,25 0,16" fill={CHH_COLORS.dark} opacity="0.55" />
        <polygon points="44,13 22,22 22,25 44,16" fill={CHH_COLORS.dark} opacity="0.4" />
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
      stroke={CHH_COLORS.dark}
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
export default function CelebrityHolidaysHadjSuccessDecoration() {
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
