'use client';

import { useTranslations } from 'next-intl';

import {
  applyCategoryChange,
  deviatesFromIata,
  IATA_DEVIATION_WARNING,
  isPersonTypeCategory,
  parseAgeInput,
  PERSON_TYPE_CATEGORY_OPTIONS,
  validatePersonTypeCategoryFields,
} from '@/lib/booking-settings/booking-categories';
import { PRICE_RULE_KINDS, validatePersonType } from '@/lib/types/person-type';
import InputField from '@/components/forms/InputField';
import { useBookingSettingsMessage } from '@/hooks/useBookingSettingsMessage';

import type { PersonTypeConfigInput, PriceRule, PriceRuleKind } from '@/lib/types/person-type';

/**
 * Patch to apply when the organiser switches a person type's price-rule
 * kind. Mirrors the kind/room_places compatibility rule enforced by
 * `validatePersonType` (fixed ⇒ 0 places; discount ⇒ ≥1 place) so the row
 * never lands on a combination the save gate would reject without the
 * organiser understanding why.
 */
export function applyPriceRuleKindChange(
  current: PersonTypeConfigInput,
  kind: PriceRuleKind,
): Partial<PersonTypeConfigInput> {
  const previousAmount =
    current.price_rule && 'amount' in current.price_rule ? current.price_rule.amount : 0;

  if (kind === 'fixed') {
    return { price_rule: { kind: 'fixed', amount: previousAmount ?? 0 }, room_places: 0 };
  }
  if (kind === 'discount') {
    const roomPlaces = current.room_places ?? 1;
    return {
      price_rule: { kind: 'discount', amount: previousAmount ?? 0 },
      room_places: roomPlaces > 0 ? roomPlaces : 1,
    };
  }
  return { price_rule: { kind: 'none' } };
}

function parseNonNegativeInt(value: string, fallback: number): number {
  const parsed = parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

type OnChangePatch = (patch: Partial<PersonTypeConfigInput>) => void;

function DeleteIcon() {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      />
    </svg>
  );
}

function VolgordeCell({
  person,
  index,
  onChange,
}: {
  person: PersonTypeConfigInput;
  index: number;
  onChange: OnChangePatch;
}) {
  return (
    <InputField
      type="number"
      value={person.sortOrder ?? person.order ?? index}
      onChange={(value) =>
        onChange({
          sortOrder: parseNonNegativeInt(value, index),
          order: parseNonNegativeInt(value, index),
        })
      }
    />
  );
}

function CategoryCell({
  person,
  onChange,
}: {
  person: PersonTypeConfigInput;
  onChange: OnChangePatch;
}) {
  const translate = useTranslations('trips.categories');
  return (
    <select
      aria-label={translate('ui.category')}
      value={isPersonTypeCategory(person.category) ? person.category : ''}
      onChange={(evt) =>
        onChange(applyCategoryChange(person, evt.target.value as '' | 'adult' | 'child' | 'infant'))
      }
      className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-700"
    >
      <option value="">{translate('ui.chooseCategory')}</option>
      {PERSON_TYPE_CATEGORY_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {translate(`person.${option.value}`)}
        </option>
      ))}
    </select>
  );
}

function AgeCell({
  label,
  value,
  placeholder,
  onValueChange,
}: {
  label: string;
  value: number | null | undefined;
  placeholder?: string;
  onValueChange: (value: number | undefined) => void;
}) {
  return (
    <input
      type="number"
      min={0}
      step={1}
      aria-label={label}
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(evt) => onValueChange(parseAgeInput(evt.target.value))}
      className="w-24 rounded-lg border border-yellow-400 px-3 py-2 transition-colors focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
    />
  );
}

function CategoryAgeCells({
  person,
  onChange,
}: {
  person: PersonTypeConfigInput;
  onChange: OnChangePatch;
}) {
  const translate = useTranslations('trips.categories.ui');
  return (
    <>
      <td className="px-4 py-2">
        <CategoryCell person={person} onChange={onChange} />
      </td>
      <td className="px-4 py-2">
        <AgeCell
          label={translate('minAge')}
          value={person.min_age}
          onValueChange={(value) => onChange({ min_age: value })}
        />
      </td>
      <td className="px-4 py-2">
        <AgeCell
          label={translate('maxAge')}
          value={person.max_age}
          placeholder={translate('noMaximum')}
          onValueChange={(value) => onChange({ max_age: value ?? null })}
        />
      </td>
    </>
  );
}

function PriceRuleKindSelect({
  kind,
  onKindChange,
}: {
  kind: PriceRuleKind;
  onKindChange: (kind: PriceRuleKind) => void;
}) {
  const translate = useTranslations('trips.categories');
  return (
    <select
      aria-label={translate('ui.priceRule')}
      value={kind}
      onChange={(evt) => onKindChange(evt.target.value as PriceRuleKind)}
      className="rounded border border-gray-300 px-3 py-2 text-sm text-gray-700"
    >
      {Object.keys(PRICE_RULE_KINDS).map((value) => (
        <option key={value} value={value}>
          {translate(`priceKind.${value}`)}
        </option>
      ))}
    </select>
  );
}

function PriceRuleAmountCell({
  person,
  onChange,
}: {
  person: PersonTypeConfigInput;
  onChange: OnChangePatch;
}) {
  const kind = person.price_rule?.kind ?? 'none';
  if (!PRICE_RULE_KINDS[kind]?.requiresAmount) {
    return <span className="text-sm text-gray-400">—</span>;
  }
  const amount = person.price_rule && 'amount' in person.price_rule ? person.price_rule.amount : 0;
  return (
    <InputField
      type="number"
      min={0}
      value={amount}
      onChange={(value) =>
        onChange({ price_rule: { kind, amount: parseFloat(value) || 0 } as PriceRule })
      }
    />
  );
}

function RoomPlacesCell({
  person,
  onChange,
}: {
  person: PersonTypeConfigInput;
  onChange: OnChangePatch;
}) {
  return (
    <InputField
      type="number"
      min={0}
      value={person.room_places ?? 1}
      onChange={(value) => onChange({ room_places: parseNonNegativeInt(value, 0) })}
    />
  );
}

function ActiveToggleCell({
  person,
  onChange,
}: {
  person: PersonTypeConfigInput;
  onChange: OnChangePatch;
}) {
  return (
    <label className="relative inline-flex cursor-pointer items-center">
      <input
        type="checkbox"
        checked={person.active !== false}
        onChange={(evt) => onChange({ active: evt.target.checked })}
        className="peer sr-only"
      />
      <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:after:right-[2px] rtl:after:left-auto rtl:peer-checked:after:-translate-x-full" />
    </label>
  );
}

function TextCell({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return <InputField type="text" value={value} onChange={onChange} placeholder={placeholder} />;
}

function RemoveButtonCell({ onRemove }: { onRemove: () => void }) {
  const translate = useTranslations('trips.categories.ui');
  return (
    <button
      type="button"
      onClick={onRemove}
      className="text-red-500 transition-colors hover:text-red-700"
      title={translate('remove')}
    >
      <DeleteIcon />
    </button>
  );
}

function PersonTypeIdentityCells({
  person,
  index,
  kind,
  onChange,
}: {
  person: PersonTypeConfigInput;
  index: number;
  kind: PriceRuleKind;
  onChange: OnChangePatch;
}) {
  return (
    <>
      <td className="px-4 py-2">
        <VolgordeCell person={person} index={index} onChange={onChange} />
      </td>
      <td className="px-4 py-2">
        <TextCell value={person.name ?? ''} onChange={(value) => onChange({ name: value })} />
      </td>
      <td className="px-4 py-2">
        <TextCell
          value={person.description ?? ''}
          onChange={(value) => onChange({ description: value })}
        />
      </td>
      <CategoryAgeCells person={person} onChange={onChange} />
      <td className="px-4 py-2">
        <PriceRuleKindSelect
          kind={kind}
          onKindChange={(nextKind) => onChange(applyPriceRuleKindChange(person, nextKind))}
        />
      </td>
      <td className="px-4 py-2">
        <PriceRuleAmountCell person={person} onChange={onChange} />
      </td>
    </>
  );
}

function PersonTypeRowCells({
  person,
  index,
  kind,
  showActiveColumn,
  onChange,
  onRemove,
}: {
  person: PersonTypeConfigInput;
  index: number;
  kind: PriceRuleKind;
  showActiveColumn: boolean;
  onChange: OnChangePatch;
  onRemove: () => void;
}) {
  return (
    <>
      <PersonTypeIdentityCells person={person} index={index} kind={kind} onChange={onChange} />
      <td className="px-4 py-2">
        <RoomPlacesCell person={person} onChange={onChange} />
      </td>
      <td className="px-4 py-2">
        <TextCell
          value={person.label_singular ?? ''}
          onChange={(value) => onChange({ label_singular: value })}
          placeholder={person.name || ''}
        />
      </td>
      {showActiveColumn && (
        <td className="px-4 py-2">
          <ActiveToggleCell person={person} onChange={onChange} />
        </td>
      )}
      <td className="px-4 py-2">
        <RemoveButtonCell onRemove={onRemove} />
      </td>
    </>
  );
}

function RowErrors({ errors, columnCount }: { errors: string[]; columnCount: number }) {
  const translateMessage = useBookingSettingsMessage();
  if (errors.length === 0) {
    return null;
  }
  return (
    <tr className="border-b border-gray-100 bg-red-50">
      <td colSpan={columnCount} className="px-4 py-1 text-xs text-red-600">
        {errors.map(translateMessage).join(' ')}
      </td>
    </tr>
  );
}

function IataWarning({ columnCount }: { columnCount: number }) {
  const translateMessage = useBookingSettingsMessage();
  return (
    <tr className="border-b border-gray-100 bg-yellow-50">
      <td
        colSpan={columnCount}
        role="status"
        data-testid="iata-deviation-warning"
        className="px-4 py-1 text-xs text-yellow-800"
      >
        {translateMessage(IATA_DEVIATION_WARNING)}
      </td>
    </tr>
  );
}

export interface PersonTypeEditRowProps {
  person: PersonTypeConfigInput;
  index: number;
  /** Org settings page shows an "Actief" toggle column; the trip override editor does not. */
  showActiveColumn?: boolean;
  onChange: OnChangePatch;
  onRemove: () => void;
}

/** One editable `<tr>` (plus an optional inline-error `<tr>`) for a person type. */
export default function PersonTypeEditRow({
  person,
  index,
  showActiveColumn = false,
  onChange,
  onRemove,
}: PersonTypeEditRowProps) {
  const errors = [...validatePersonType(person), ...validatePersonTypeCategoryFields(person)];
  const kind = person.price_rule?.kind ?? 'none';
  const columnCount = 11 + (showActiveColumn ? 1 : 0);

  return (
    <>
      <tr className="border-b border-gray-100">
        <PersonTypeRowCells
          person={person}
          index={index}
          kind={kind}
          showActiveColumn={showActiveColumn}
          onChange={onChange}
          onRemove={onRemove}
        />
      </tr>
      <RowErrors errors={errors} columnCount={columnCount} />
      {deviatesFromIata(person) && <IataWarning columnCount={columnCount} />}
    </>
  );
}
