// Card #847: the three information blocks between the questions, with the drawings of the design.

const BLOCK_TITLE = 'text-[24px] leading-[1.2] font-bold tracking-[-0.02em] text-inherit';
const HALF_BLOCK =
  'flex-1 rounded-[30px] px-[clamp(24px,3vw,44px)] py-9 text-[18px] tracking-normal text-[var(--hajj-ink)]';

const FAMILY_MEMBER_COUNT = 7;
const PERSON_WIDTH = 62;

const REGISTRATION_CHECKS = [
  'Je paspoort is na aankomst nog minimaal 6 maanden geldig',
  'Je pasfoto ligt klaar',
  'Je scans zijn duidelijk, volledig en actueel',
  'Je gegevens zijn exact gelijk aan je paspoort',
];

// The longest stay fills the bar; the others are drawn to scale.
const MINIMUM_STAYS = [
  { label: 'Mashair', days: 6 },
  { label: 'Non-shifting', days: 10 },
  { label: 'Shifting', days: 14 },
];
const LONGEST_STAY = Math.max(...MINIMUM_STAYS.map((stay) => stay.days));

function Person({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <circle cx={25} cy={13} r={12} />
      <path d="M0 58c0-18 9-28 25-28s25 10 25 28z" />
    </g>
  );
}

export function AccountSizeBlock() {
  return (
    <div className={`${HALF_BLOCK} bg-[var(--hajj-surface-deep)]`}>
      <h4 className={BLOCK_TITLE}>Hoeveel mensen passen er in één account?</h4>
      <svg
        viewBox="0 0 520 60"
        className="mt-[34px] mb-[26px] block w-full max-w-[520px]"
        aria-hidden="true"
      >
        <g className="fill-[var(--hajj-ink)]">
          <Person x={0} />
          <path d="M64 38h14M71 31v14" className="stroke-[var(--hajj-ink)]" strokeWidth={3} />
        </g>
        <g className="fill-[var(--hajj-accent)]">
          {Array.from({ length: FAMILY_MEMBER_COUNT }, (_, index) => (
            <Person key={index} x={92 + index * PERSON_WIDTH} />
          ))}
        </g>
      </svg>
      <p className="leading-[1.5]">
        1 hoofdgebruiker en maximaal 7 familieleden: samen 8 personen.
      </p>
    </div>
  );
}

function CheckMark() {
  return (
    <svg width={26} height={26} viewBox="0 0 26 26" className="shrink-0" aria-hidden="true">
      <circle cx={13} cy={13} r={13} className="fill-[var(--hajj-ink)]" />
      <path
        d="M8 13.5l3.5 3.5 7-7.5"
        fill="none"
        className="stroke-[var(--hajj-accent)]"
        strokeWidth={2.5}
      />
    </svg>
  );
}

export function RegistrationCheckBlock() {
  return (
    <div className={`${HALF_BLOCK} bg-[var(--hajj-accent)]`}>
      <h4 className={BLOCK_TITLE}>Check voordat je je registreert</h4>
      <ul className="mt-[22px] flex flex-col gap-3.5 leading-[1.4]">
        {REGISTRATION_CHECKS.map((check) => (
          <li key={check} className="flex gap-3.5">
            <CheckMark />
            <span>{check}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MinimumStayBlock() {
  return (
    <div className="mt-5 rounded-[30px] bg-[var(--hajj-ink)] px-[clamp(24px,4.5vw,64px)] py-10 tracking-normal text-[#FCF9EF] md:mb-4">
      <h4 className={BLOCK_TITLE}>Minimaal verblijf, volgens de algemene Nusuk-informatie</h4>
      <dl className="mt-[26px] flex flex-col gap-3 text-[17px]">
        {MINIMUM_STAYS.map(({ label, days }) => (
          <div
            key={label}
            className="grid grid-cols-[clamp(92px,13vw,180px)_minmax(0,1fr)] items-center gap-3"
          >
            <dt>{label}</dt>
            <dd
              style={{ width: `${(days / LONGEST_STAY) * 100}%` }}
              className="rounded-lg bg-[var(--hajj-accent)] px-[clamp(10px,1.3vw,18px)] py-[13px] text-base leading-[1.2] font-bold whitespace-nowrap text-[var(--hajj-ink)]"
            >
              {days} dagen
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
