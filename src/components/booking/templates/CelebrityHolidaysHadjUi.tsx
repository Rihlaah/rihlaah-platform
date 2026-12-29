'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';

import { CHH_COLORS } from './CelebrityHolidaysHadjTheme';

export function GoldCheck({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={CHH_COLORS.gold}
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

// 36px outline icons of the reference checkout's notice ("i") and
// confirmation (check) blocks (cards #224 / #227): a 2px gold ring.
export function InfoCircleIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      stroke={CHH_COLORS.gold}
      strokeWidth="2"
      strokeLinecap="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="16" />
      <line x1="18" y1="16" x2="18" y2="26" />
      <circle cx="18" cy="11" r="1.4" fill={CHH_COLORS.gold} stroke="none" />
    </svg>
  );
}

export function CheckCircleIcon({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      stroke={CHH_COLORS.gold}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="16" />
      <polyline points="11 18.5 16 23.5 25 13.5" />
    </svg>
  );
}

export function GreenStar({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={CHH_COLORS.green}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6L12 2z" />
    </svg>
  );
}

// Gold date-pill plane icons from the "Vertrekdatum" flight card, 28x17,
// mirrored per direction (spec §4/§5).
const PLANE_PILL_PATHS = {
  outbound:
    'M27.714 0.608791L27.6538 0.555284C27.134 0.191472 26.3938 0 25.5145 0C24.1167 0 22.6691 0.474014 22.0162 0.91863L16.8709 4.43162L6.84059 6.56207C6.75279 6.5812 6.67128 6.61558 6.59686 6.66621C6.40212 6.80114 6.28982 7.03072 6.30265 7.26652C6.32271 7.60514 6.58146 7.8743 6.91533 7.90533L11.1571 8.33245L7.0225 11.1548C5.79146 10.5897 4.6228 10.0415 3.54777 9.52678C1.88176 8.72822 0.794138 8.58769 0.283028 9.09904C-0.24908 9.63145 0.0976222 10.5411 0.287461 10.8185L4.27026 15.9821C4.40426 16.1778 4.55817 16.2899 4.74288 16.3236C5.04945 16.3763 5.31566 16.1927 5.59307 15.9961L6.60152 15.3013L12.2039 12.5809L11.384 15.509C11.2941 15.8335 11.4511 16.1703 11.7577 16.3117C11.8448 16.3519 11.9428 16.3729 12.0397 16.3729C12.178 16.3729 12.3104 16.3318 12.4257 16.2547C12.5002 16.2047 12.5599 16.1422 12.6097 16.0665L15.8154 11.1947L17.7763 8.90041L26.4719 2.96393C26.605 2.87356 26.7348 2.79019 26.8651 2.70611C27.1649 2.51488 27.4484 2.33344 27.6525 2.1275C28.0919 1.68965 28.1171 1.20094 27.714 0.608791Z',
  return:
    'M0.286022 0.608791L0.346218 0.555284C0.866037 0.191472 1.60618 0 2.48554 0C3.88331 0 5.33094 0.474014 5.98383 0.91863L11.1291 4.43162L21.1594 6.56207C21.2472 6.5812 21.3287 6.61558 21.4031 6.66621C21.5979 6.80114 21.7102 7.03072 21.6974 7.26652C21.6773 7.60514 21.4185 7.8743 21.0847 7.90533L16.8429 8.33245L20.9775 11.1548C22.2085 10.5897 23.3772 10.0415 24.4522 9.52678C26.1182 8.72822 27.2059 8.58769 27.717 9.09904C28.2491 9.63145 27.9024 10.5411 27.7125 10.8185L23.7297 15.9821C23.5957 16.1778 23.4418 16.2899 23.2571 16.3236C22.9506 16.3763 22.6843 16.1927 22.4069 15.9961L21.3985 15.3013L15.7961 12.5809L16.616 15.509C16.7059 15.8335 16.5489 16.1703 16.2423 16.3117C16.1552 16.3519 16.0572 16.3729 15.9603 16.3729C15.822 16.3729 15.6896 16.3318 15.5743 16.2547C15.4998 16.2047 15.4401 16.1422 15.3903 16.0665L12.1846 11.1947L10.2237 8.90041L1.5281 2.96393C1.39496 2.87356 1.26516 2.79019 1.13489 2.70611C0.835085 2.51488 0.551609 2.33344 0.347462 2.1275C-0.0918674 1.68965 -0.117065 1.20094 0.286022 0.608791Z',
} as const;

export function GoldPlanePill({
  direction,
  className = 'h-[17px] w-[28px]',
}: {
  direction: keyof typeof PLANE_PILL_PATHS;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 28 17" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <path d={PLANE_PILL_PATHS[direction]} fill={CHH_COLORS.gold} />
    </svg>
  );
}

// Grey "Vertrek"/"Aankomst" row icons from the flight-detail rows, 13x10 and
// 15x14 respectively (spec §4/§5) -- distinct from the gold date-pill icons.
export function VertrekIcon({ className = 'h-[10px] w-[13px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 13 10" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <line
        x1="0.570312"
        y1="8.95726"
        x2="12.3395"
        y2="8.95726"
        stroke={CHH_COLORS.muted}
        strokeWidth="0.653846"
      />
      <path
        d="M12.2154 1.04203L12.1901 1.01954C11.9716 0.866614 11.6605 0.786133 11.2909 0.786133C10.7034 0.786133 10.0949 0.985375 9.82046 1.17226L7.65773 2.64887L3.44171 3.54437C3.4048 3.55241 3.37054 3.56686 3.33926 3.58814C3.25741 3.64485 3.2102 3.74135 3.2156 3.84047C3.22403 3.9828 3.33279 4.09593 3.47312 4.10898L5.25607 4.28851L3.51817 5.47484C3.00073 5.23729 2.50951 5.00686 2.05764 4.79052C1.35737 4.45486 0.900206 4.39579 0.685371 4.61073C0.46171 4.83452 0.60744 5.21689 0.687235 5.33346L2.36132 7.5039C2.41765 7.58615 2.48234 7.63326 2.55998 7.64741C2.68884 7.66957 2.80074 7.59243 2.91734 7.50979L3.34122 7.21771L5.69607 6.07427L5.35146 7.30502C5.31367 7.44143 5.37964 7.58298 5.5085 7.64244C5.54511 7.65934 5.58633 7.66814 5.62706 7.66814C5.68518 7.66814 5.74082 7.65087 5.7893 7.61848C5.82062 7.59746 5.84572 7.57118 5.86664 7.53937L7.2141 5.49161L8.03833 4.52724L11.6933 2.03196C11.7493 1.99397 11.8039 1.95893 11.8586 1.92359C11.9846 1.84321 12.1038 1.76695 12.1896 1.68038C12.3743 1.49634 12.3848 1.29092 12.2154 1.04203Z"
        fill={CHH_COLORS.muted}
      />
    </svg>
  );
}

export function AankomstIcon({ className = 'h-[14px] w-[15px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 15 14" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <line
        x1="1.57031"
        y1="11.3244"
        x2="13.3395"
        y2="11.3244"
        stroke={CHH_COLORS.muted}
        strokeWidth="0.653846"
      />
      <path
        d="M13.7788 8.41804L13.7768 8.38424C13.7304 8.12161 13.5674 7.84472 13.306 7.58336C12.8906 7.16791 12.3194 6.87854 11.9932 6.81664L9.41982 6.33148L5.80544 3.98351C5.77365 3.9631 5.73921 3.94909 5.70204 3.94202C5.60406 3.92425 5.50245 3.9591 5.43618 4.033C5.3415 4.13961 5.3384 4.29651 5.42841 4.40497L6.5622 5.79265L4.49445 5.40263C4.29654 4.86877 4.11213 4.35848 3.94559 3.88599C3.68777 3.15348 3.40627 2.78845 3.10238 2.78852C2.78598 2.78861 2.61865 3.16203 2.59265 3.30088L2.24167 6.01938C2.22334 6.11736 2.23578 6.19642 2.28067 6.26132C2.35612 6.36811 2.48979 6.39269 2.63067 6.4167L3.13694 6.5099L5.6106 7.36649L4.49665 7.99309C4.37347 8.06283 4.32003 8.20956 4.3691 8.34273C4.38304 8.38057 4.40597 8.41593 4.43477 8.44473C4.47587 8.48583 4.52741 8.51297 4.5846 8.52434C4.62161 8.53162 4.65794 8.53079 4.69523 8.52309L7.09601 8.0279L8.36074 7.92881L12.7096 8.74886C12.7761 8.76157 12.8394 8.77537 12.9031 8.7891C13.0491 8.82137 13.1873 8.85169 13.3092 8.85116C13.5699 8.8516 13.7226 8.71384 13.7788 8.41804Z"
        fill={CHH_COLORS.muted}
      />
    </svg>
  );
}

// Header/footer phone icon, 24x24 outline, stroke #BF9E3A -- spec's exact
// hex for this glyph (a near-identical variant of the goldDark token).
export function PhoneIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        d="M14.3085 15.1909L12.1675 17.2999C11.0511 16.6262 10.0139 15.8292 9.07547 14.9239C8.1719 13.9849 7.37535 12.9486 6.70047 11.8339L8.81047 9.69288C8.93709 9.56342 9.0226 9.39941 9.05623 9.22147C9.08986 9.04353 9.07011 8.85962 8.99947 8.69288L6.80047 3.55988C6.71356 3.35768 6.55689 3.19343 6.35903 3.09707C6.16116 3.0007 5.93525 2.97863 5.72247 3.03488L1.68847 4.09988C1.4865 4.15222 1.30836 4.27172 1.18332 4.43874C1.05828 4.60576 0.993799 4.81035 1.00047 5.01888C1.25738 9.7103 3.20814 14.1491 6.49047 17.5109C9.85345 20.7937 14.2938 22.7442 18.9865 22.9999C19.1947 23.0065 19.3991 22.9419 19.5657 22.8168C19.7324 22.6918 19.8515 22.5137 19.9035 22.3119L20.9695 18.2759C21.026 18.0632 21.0042 17.8373 20.908 17.6394C20.8118 17.4415 20.6476 17.2848 20.4455 17.1979L15.3165 14.9999C15.1486 14.9276 14.9629 14.9072 14.7833 14.9412C14.6037 14.9753 14.4383 15.0622 14.3085 15.1909Z"
        stroke={CHH_COLORS.phoneStroke}
        strokeWidth="2"
        strokeMiterlimit="10"
        strokeLinecap="square"
      />
      <path
        d="M14.0005 1C16.3874 1 18.6766 1.94821 20.3644 3.63604C22.0523 5.32387 23.0005 7.61305 23.0005 10"
        stroke={CHH_COLORS.phoneStroke}
        strokeWidth="2"
        strokeMiterlimit="10"
        strokeLinecap="square"
      />
      <path
        d="M14.0005 5C15.3266 5 16.5983 5.52678 17.536 6.46447C18.4737 7.40215 19.0005 8.67392 19.0005 10"
        stroke={CHH_COLORS.phoneStroke}
        strokeWidth="2"
        strokeMiterlimit="10"
        strokeLinecap="square"
      />
    </svg>
  );
}

// Check-line text on the reference site comes in three flavours:
// - hero:  18px / 500 / lh 27 dark, 20px gold check (product USP list)
// - card:  16px / 500 / lh 16 dark, 18px gold check (room + extras cards)
// - muted: 18px / 400 / lh 27 muted, 18px gold check (summary panel footer)
const CHECK_LINE_VARIANTS = {
  hero: {
    // 16px / lh 24 below the 768px mobile breakpoint (card #234).
    text: 'text-[16px] leading-[24px] font-medium md:text-[18px] md:leading-[27px]',
    icon: 'h-5 w-5',
    color: CHH_COLORS.dark,
  },
  card: {
    text: 'text-[16px] leading-[16px] font-medium',
    icon: 'h-[18px] w-[18px]',
    color: CHH_COLORS.dark,
  },
  muted: {
    text: 'text-[18px] leading-[27px] font-normal',
    icon: 'h-[18px] w-[18px]',
    color: CHH_COLORS.muted,
  },
} as const;

export type CheckLineVariant = keyof typeof CHECK_LINE_VARIANTS;

export function CheckLine({
  text,
  variant = 'card',
}: {
  text: string;
  variant?: CheckLineVariant;
}) {
  const style = CHECK_LINE_VARIANTS[variant];
  return (
    <div className="flex items-center gap-[5px]">
      <GoldCheck className={style.icon} />
      <span className={style.text} style={{ color: style.color }}>
        {text}
      </span>
    </div>
  );
}

interface StepperProps {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  disabled?: boolean;
  /** Only the increment button is off. */
  atMaximum?: boolean;
}

function SpinnerButton({
  top,
  onClick,
  disabled,
  label,
  children,
}: {
  top: string;
  onClick: () => void;
  disabled: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`absolute left-[51px] flex h-[25px] w-[25px] items-center justify-center rounded-[8px] text-black transition-opacity hover:opacity-60 disabled:cursor-not-allowed ${top}`}
    >
      {children}
    </button>
  );
}

// Reference number spinner (card #214): an 85x66 creamPale field, 20px
// radius, transparent 1px border (gold on focus), the value 24px / 700 at
// 12px from the left, and 25px chevron buttons stacked at the right edge.
export function Stepper({
  value,
  onIncrement,
  onDecrement,
  disabled = false,
  atMaximum = false,
}: StepperProps) {
  return (
    <div
      className={`relative h-[66px] w-[85px] shrink-0 rounded-[20px] border border-transparent select-none focus-within:border-[#D2B252] ${disabled ? 'opacity-50' : ''}`}
      style={{ backgroundColor: CHH_COLORS.creamPale }}
    >
      <span
        className="absolute top-[14px] left-3 text-[24px] leading-[36px] font-bold"
        style={{ color: CHH_COLORS.dark }}
      >
        {value}
      </span>
      <SpinnerButton
        top="top-[7px]"
        onClick={onIncrement}
        disabled={disabled || atMaximum}
        label="Verhogen"
      >
        <ChevronUp className="h-5 w-5" strokeWidth={2.5} />
      </SpinnerButton>
      <SpinnerButton
        top="top-[36px]"
        onClick={onDecrement}
        disabled={disabled || value <= 0}
        label="Verlagen"
      >
        <ChevronDown className="h-5 w-5" strokeWidth={2.5} />
      </SpinnerButton>
    </div>
  );
}

interface GoldChoiceProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}

// 24px rounded square (8px radius): pale gold while idle, solid gold with a
// white tick once checked -- the reference's custom checkbox (card #220).
// Card #811: a disabled box (hotel upgrade without a person with a bed) is dimmed.
export function GoldCheckbox({
  checked,
  onChange,
  label,
  disabled = false,
}: GoldChoiceProps & { disabled?: boolean }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative h-6 w-6 shrink-0 rounded-[8px] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
      style={{ backgroundColor: checked ? CHH_COLORS.gold : CHH_COLORS.checkIdle }}
    >
      {checked && (
        <span
          aria-hidden="true"
          className="absolute top-[3px] left-[8px] h-[15px] w-[7px] rotate-45 border-r-2 border-b-2 border-white"
        />
      )}
    </button>
  );
}

// Same square, but a radio: selecting shows a white dot and the choice can
// only be moved to the sibling option, never cleared (card #212).
export function GoldRadio({ checked, onChange, label }: GoldChoiceProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      onClick={() => !checked && onChange(true)}
      className="relative h-6 w-6 shrink-0 rounded-[8px] transition-colors"
      style={{ backgroundColor: checked ? CHH_COLORS.gold : CHH_COLORS.checkIdle }}
    >
      {checked && (
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        />
      )}
    </button>
  );
}

// "1. Vertrekdatum" style section heading: the reference h3 token, 38px /
// weight 500 / line-height 1.1 (card #205); 20px on mobile (card #234). The gap to the content below
// differs per section on the reference, hence the spacing prop.
export function SectionHeading({
  children,
  spacing = 30,
}: {
  children: React.ReactNode;
  spacing?: number;
}) {
  return (
    <h2
      className="text-[20px] leading-[1.1] font-medium md:text-[38px]"
      style={{ color: CHH_COLORS.dark, marginBottom: spacing }}
    >
      {children}
    </h2>
  );
}

export function formatDutchPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const match = digits.match(/^(0\d{2})(\d{3})(\d{4})$/);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : phone;
}

// Reference-site price notation (cards #194/#217): no thousands separator
// ("€ 2675", not "€ 2.675"), whole amounts without decimals, and a fractional
// amount always padded to two decimals ("881,70", never "881,7").
export function formatEuro(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace('.', ',');
}

const PERSOONS_ROOM_PATTERN = /^(\d+)[\s-]*persoons(?:[\s-]*kamer)?$/i;

// The database stores room types as "1-persoons"; the reference site prints
// "1 Persoonskamer" on the room cards and "1 persoonskamer" in the summary
// panel (cards #211/#216). Anything that doesn't follow the N-persoons
// convention is shown as-is.
export function formatRoomTypeName(
  roomType: string | undefined,
  style: 'title' | 'plain' = 'title',
): string {
  const name = (roomType ?? '').trim();
  const match = name.match(PERSOONS_ROOM_PATTERN);
  if (!match) {
    return name || 'Kamer';
  }
  return `${match[1]} ${style === 'title' ? 'Persoonskamer' : 'persoonskamer'}`;
}
