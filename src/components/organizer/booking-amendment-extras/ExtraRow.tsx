import { personQuantityLimit } from '@/lib/booking-amendment/extras-matrix';

import QuantityStepper from './QuantityStepper';

import type {
  MatrixExtra,
  MatrixPerson,
  QuantityChange,
  QuantityOf,
} from '@/lib/booking-amendment/extras-matrix';

/** Card #650 round 3: one extra of the matrix, the name first (sticky) and a stepper per pilgrim. */

export const ROW_HEADER_CLASSES =
  'sticky start-0 z-10 min-w-36 border-e border-b border-gray-100 bg-white px-3 py-2 text-start text-sm font-medium text-gray-900';

interface ExtraRowProps {
  extra: MatrixExtra;
  persons: MatrixPerson[];
  quantityOf: QuantityOf;
  onChange: QuantityChange;
}

export default function ExtraRow({ extra, persons, quantityOf, onChange }: ExtraRowProps) {
  return (
    <tr>
      <th scope="row" className={ROW_HEADER_CLASSES}>
        {extra.name}
      </th>
      {persons.map((person) => (
        <td key={person.key} className="border-b border-gray-100 px-2 py-2">
          <QuantityStepper
            value={quantityOf(person.key, extra.code)}
            extraName={extra.name}
            personName={person.name}
            testId={`extras-cell-${person.key}-${extra.code}`}
            max={personQuantityLimit(extra.maxPerPerson)}
            onChange={(quantity) => onChange(person.key, extra.code, quantity)}
          />
        </td>
      ))}
    </tr>
  );
}
