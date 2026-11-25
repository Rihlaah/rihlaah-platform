/** Head-and-shoulders outline over the crop frame: the face fills 70-80% of the photo. */
export default function HeadAndShouldersGuide() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <ellipse
        cx="50"
        cy="44"
        rx="26"
        ry="34"
        fill="none"
        stroke="white"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      <path
        d="M10 100 C14 86 30 80 50 80 C70 80 86 86 90 100"
        fill="none"
        stroke="white"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
    </svg>
  );
}
