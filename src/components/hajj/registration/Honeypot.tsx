// Card #683: the `website` field. Never filled in by people: hidden from sight, from the keyboard
// and from screen readers. A bot that fills it gets a normal-looking answer and nothing is stored.
export default function Honeypot({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div aria-hidden="true" className="absolute -start-[10000px] h-px w-px overflow-hidden">
      <label htmlFor="hajj-website">Website</label>
      <input
        id="hajj-website"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
