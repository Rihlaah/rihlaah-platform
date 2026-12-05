// A face-shaped cut-out over the crop: everything outside the oval is dimmed.
export default function PasfotoFaceOverlay() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 300 400"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        fill="rgba(0,0,0,0.45)"
        d="M0 0H300V400H0Z M150 55C105 55 80 100 80 150C80 205 112 250 150 250C188 250 220 205 220 150C220 100 195 55 150 55Z"
      />
      <path
        d="M150 55C105 55 80 100 80 150C80 205 112 250 150 250C188 250 220 205 220 150C220 100 195 55 150 55Z"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeDasharray="7 5"
      />
      <path
        d="M30 400C40 320 90 280 150 280C210 280 260 320 270 400"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2"
        strokeDasharray="7 5"
        opacity="0.8"
      />
    </svg>
  );
}
