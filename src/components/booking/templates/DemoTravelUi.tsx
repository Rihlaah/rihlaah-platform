'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';

import { DT_COLORS } from './DemoTravelTheme';

export function GoldCheck({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke={DT_COLORS.gold}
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

export function GreenStar({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={DT_COLORS.green}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6L12 2z" />
    </svg>
  );
}

export function PlaneIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={DT_COLORS.green}
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
    </svg>
  );
}

// Amenity check-line text: 16px / weight 500 / line-height 1em / #231F20 (spec §8.2).
export function CheckLine({ text, bold = false }: { text: string; bold?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <GoldCheck className="mt-0.5 h-4 w-4" />
      <span
        className="text-[16px] leading-[1]"
        style={{ color: DT_COLORS.dark, fontWeight: bold ? 700 : 500 }}
      >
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
}

// Global input token: creamPale bg, transparent border, 20px radius, gold
// border on focus (spec §3) -- the stepper's chrome matches every other
// input on the reference site.
export function Stepper({ value, onIncrement, onDecrement, disabled = false }: StepperProps) {
  return (
    <div
      className={`flex items-center gap-3 rounded-[20px] border border-transparent px-4 py-2 select-none focus-within:border-[#D2B252] ${disabled ? 'opacity-50' : ''}`}
      style={{ backgroundColor: DT_COLORS.creamPale }}
    >
      <span className="min-w-5 text-center text-lg font-bold" style={{ color: DT_COLORS.dark }}>
        {value}
      </span>
      <div className="flex flex-col">
        <button
          type="button"
          onClick={onIncrement}
          disabled={disabled}
          aria-label="Verhogen"
          className="transition-opacity hover:opacity-60 disabled:cursor-not-allowed"
        >
          <ChevronUp className="h-4 w-4" style={{ color: DT_COLORS.dark }} />
        </button>
        <button
          type="button"
          onClick={onDecrement}
          disabled={disabled || value <= 0}
          aria-label="Verlagen"
          className="transition-opacity hover:opacity-60 disabled:cursor-not-allowed"
          style={{ opacity: value <= 0 ? 0.3 : undefined }}
        >
          <ChevronDown className="h-4 w-4" style={{ color: DT_COLORS.dark }} />
        </button>
      </div>
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="relative h-6 w-11 shrink-0 rounded-full transition-colors"
      style={{ backgroundColor: checked ? DT_COLORS.gold : '#d1d5db' }}
    >
      <span
        className="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all"
        style={{ left: checked ? '22px' : '2px' }}
      />
    </button>
  );
}

// "1. Vertrekdatum" style section heading: 20px / weight 500 (spec §1, h3 override).
export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-5 text-[20px] leading-[1.1] font-medium" style={{ color: DT_COLORS.dark }}>
      {children}
    </h2>
  );
}

export function formatDutchPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const match = digits.match(/^(0\d{2})(\d{3})(\d{4})$/);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : phone;
}

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}
