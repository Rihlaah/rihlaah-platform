// Card #847: the illustrations on the topic banners, drawn as in Celebrity's design. Decorative: the
// title next to them says what the topic is about.

export function RegistrationIllustration() {
  return (
    <svg
      width={300}
      height={200}
      viewBox="0 0 300 200"
      className="h-auto max-w-full tracking-normal"
      aria-hidden="true"
    >
      <rect width={300} height={200} rx={12} fill="#FFFFFF" />
      <path d="M0 36V12A12 12 0 0 1 12 0h276a12 12 0 0 1 12 12v24z" fill="#231F20" />
      <rect x={14} y={8} width={272} height={20} rx={10} fill="#FCF9EF" />
      <text x={28} y={22.5} fontSize={13} fill="#231F20">
        hajj.nusuk.sa
      </text>
      <rect x={55} y={96} width={190} height={44} rx={8} fill="#D2B252" />
      <text x={150} y={123} fontSize={16} fontWeight={700} textAnchor="middle" fill="#231F20">
        Start Registration
      </text>
    </svg>
  );
}

function Passport() {
  return (
    <>
      <rect x={10} y={12} width={94} height={130} rx={8} fill="#231F20" />
      <text x={57} y={40} fontSize={12} fontWeight={700} textAnchor="middle" fill="#D2B252">
        PASPOORT
      </text>
      <g fill="none" stroke="#D2B252" strokeWidth={2}>
        <circle cx={57} cy={76} r={23} />
        <ellipse cx={57} cy={76} rx={10} ry={23} />
        <path d="M34 76h46" />
      </g>
      <rect x={46} y={118} width={22} height={8} rx={2} fill="#D2B252" />
    </>
  );
}

function PassportPhoto() {
  return (
    <>
      <rect
        x={121}
        y={14}
        width={86}
        height={116}
        rx={5}
        fill="#FFFFFF"
        stroke="#231F20"
        strokeWidth={2.5}
      />
      <circle cx={164} cy={68} r={19} fill="#231F20" />
      <path d="M127 128c0-25 15-37 37-37s37 12 37 37z" fill="#231F20" />
    </>
  );
}

function Envelope() {
  return (
    <>
      <rect
        x={226}
        y={14}
        width={92}
        height={60}
        rx={6}
        fill="#FFFFFF"
        stroke="#231F20"
        strokeWidth={2.5}
      />
      <path d="M228 18l44 34 44-34" fill="none" stroke="#231F20" strokeWidth={2.5} />
    </>
  );
}

function Phone() {
  return (
    <>
      <rect x={246} y={88} width={52} height={92} rx={9} fill="#231F20" />
      <rect x={251} y={97} width={42} height={74} rx={3} fill="#FCF9EF" />
      <rect x={255} y={112} width={34} height={20} rx={4} fill="#D2B252" />
      <text x={272} y={126} fontSize={11} fontWeight={700} textAnchor="middle" fill="#231F20">
        sms
      </text>
    </>
  );
}

function CheckedLabel({ x, width, label }: { x: number; width: number; label: string }) {
  return (
    <g transform={`translate(${x} 168)`}>
      <rect width={width} height={28} rx={14} fill="#FFFFFF" />
      <circle cx={14} cy={14} r={8} fill="#D2B252" />
      <path d="M10.5 14l2.5 2.5 4.5-5" fill="none" stroke="#231F20" strokeWidth={2} />
      <text x={28} y={18}>
        {label}
      </text>
    </g>
  );
}

export function DocumentsIllustration() {
  return (
    <svg
      width={330}
      height={210}
      viewBox="0 0 330 210"
      className="h-auto max-w-full tracking-normal"
      aria-hidden="true"
    >
      <g transform="rotate(-6 56 76)">
        <Passport />
      </g>
      <g transform="rotate(3 164 76)">
        <PassportPhoto />
      </g>
      <g transform="rotate(6 272 44)">
        <Envelope />
      </g>
      <g transform="rotate(-5 272 134)">
        <Phone />
      </g>
      <g fontSize={12} fontWeight={700} fill="#231F20">
        <CheckedLabel x={6} width={96} label="Paspoort" />
        <CheckedLabel x={122} width={88} label="Pasfoto" />
        <text x={272} y={202} textAnchor="middle">
          E-mail en mobiel
        </text>
      </g>
    </svg>
  );
}

export function PaymentIllustration() {
  return (
    <svg
      width={340}
      height={130}
      viewBox="0 0 340 130"
      className="h-auto max-w-full tracking-normal"
      aria-hidden="true"
    >
      <rect x={0} y={4} width={112} height={122} rx={10} fill="#FCF9EF" />
      <g fill="none" stroke="#231F20" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M26 50l30-18 30 18zM34 59v20M49 59v20M63 59v20M78 59v20M24 88h64" />
      </g>
      <text x={56} y={112} fontSize={13} fontWeight={700} textAnchor="middle" fill="#231F20">
        Jouw bank
      </text>
      <path d="M122 65h72" stroke="#D2B252" strokeWidth={3} strokeLinecap="round" />
      <rect x={204} y={4} width={136} height={122} rx={12} fill="#D2B252" />
      <path d="M204 32V16a12 12 0 0 1 12-12h112a12 12 0 0 1 12 12v16z" fill="#AE8C2B" />
      <text x={216} y={54} fontSize={17} fontWeight={700} fill="#231F20">
        E-wallet
      </text>
      <rect x={216} y={68} width={112} height={10} rx={5} fill="#231F20" />
      <text x={216} y={104} fontSize={14} fill="#231F20">
        Tegoed
      </text>
      <circle cx={314} cy={100} r={14} fill="#231F20" />
      <path d="M308 100.5l4 4 8-8.5" fill="none" stroke="#D2B252" strokeWidth={3} />
    </svg>
  );
}

function OtherPackage() {
  return (
    <>
      <rect x={0} y={14} width={98} height={150} rx={8} fill="#FFFFFF" />
      <rect x={14} y={28} width={70} height={50} rx={5} fill="#F2ECD7" />
      <path d="M26 64l14-16 9 10 9-10 14 16" fill="none" stroke="#6A6965" strokeWidth={2.5} />
      <rect x={14} y={88} width={70} height={7} rx={3.5} fill="#F2ECD7" />
      <rect x={14} y={103} width={50} height={7} rx={3.5} fill="#F2ECD7" />
      <circle cx={49} cy={136} r={12} fill="none" stroke="#F2ECD7" strokeWidth={2.5} />
    </>
  );
}

function Traveller({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <circle cx={20} cy={198} r={20} fill="#D2B252" stroke="#231F20" strokeWidth={2.5} />
      <circle cx={20} cy={193} r={6.5} fill="#231F20" />
      <path d="M8 213c0-8 5-12 12-12s12 4 12 12c-7 6-17 6-24 0z" fill="#231F20" />
    </g>
  );
}

export function PackagesIllustration() {
  return (
    <svg
      width={330}
      height={220}
      viewBox="0 0 330 220"
      className="h-auto max-w-full tracking-normal"
      aria-hidden="true"
    >
      <OtherPackage />
      <g transform="translate(232 0)">
        <OtherPackage />
      </g>
      <rect
        x={110}
        y={4}
        width={110}
        height={166}
        rx={10}
        fill="#FFFFFF"
        stroke="#231F20"
        strokeWidth={3.5}
      />
      <rect x={127} y={20} width={76} height={56} rx={5} fill="#231F20" />
      <path d="M140 60l16-18 9 11 9-11 16 18" fill="none" stroke="#D2B252" strokeWidth={3} />
      <rect x={127} y={88} width={76} height={8} rx={4} fill="#F2ECD7" />
      <rect x={127} y={104} width={54} height={8} rx={4} fill="#F2ECD7" />
      <circle cx={165} cy={140} r={15} fill="#D2B252" />
      <path d="M158 140.5l5 5 9-10" fill="none" stroke="#231F20" strokeWidth={3} />
      <Traveller x={122} />
      <Traveller x={168} />
    </svg>
  );
}

function Visa() {
  return (
    <>
      <rect x={110} y={10} width={134} height={170} rx={9} fill="#FFFFFF" />
      <text x={126} y={40} fontSize={17} fontWeight={700} fill="#231F20">
        Hadj-visum
      </text>
      <g fill="#F2ECD7">
        <rect x={126} y={56} width={102} height={7} rx={3.5} />
        <rect x={126} y={74} width={80} height={7} rx={3.5} />
        <rect x={126} y={92} width={94} height={7} rx={3.5} />
      </g>
      <circle cx={177} cy={140} r={22} fill="#D2B252" />
      <path d="M167 141l7 7 13-15" fill="none" stroke="#231F20" strokeWidth={4} />
    </>
  );
}

function MedicineJar() {
  return (
    <>
      <rect x={270} y={64} width={52} height={20} rx={4} fill="#231F20" />
      <rect
        x={262}
        y={88}
        width={68}
        height={90}
        rx={9}
        fill="#FFFFFF"
        stroke="#231F20"
        strokeWidth={2.5}
      />
      <rect x={263} y={110} width={66} height={42} fill="#D2B252" />
      <path d="M296 119v24M284 131h24" stroke="#231F20" strokeWidth={5} strokeLinecap="round" />
    </>
  );
}

export function VisaIllustration() {
  return (
    <svg
      width={340}
      height={190}
      viewBox="0 0 340 190"
      className="h-auto max-w-full tracking-normal"
      aria-hidden="true"
    >
      <g transform="rotate(-6 56 82) translate(0 4)">
        <Passport />
      </g>
      <g transform="rotate(3 176 95)">
        <Visa />
      </g>
      <g transform="rotate(-4 296 120)">
        <MedicineJar />
      </g>
    </svg>
  );
}
