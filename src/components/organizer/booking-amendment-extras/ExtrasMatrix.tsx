'use client';

import { useId } from 'react';

import { personTotal, sumQuantities } from '@/lib/booking-amendment/extras-matrix';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import ExtraRow from './ExtraRow';
import PilgrimColumnHeader from './PilgrimColumnHeader';
import TotalsRow from './TotalsRow';

import type {
  MatrixExtra,
  MatrixPerson,
  QuantityChange,
  QuantityOf,
} from '@/lib/booking-amendment/extras-matrix';

/**
 * Card #650 round 3: step 4 "Extra's" of the "Boeking wijzigen" wizard as a matrix, extras as
 * rows and pilgrims as columns. Scrolls on its own, so the extras column and the pilgrim
 * headers stay in view; the sticky column sits on the start side (right to left in Arabic).
 */

interface ExtrasMatrixProps {
  persons: MatrixPerson[];
  extras: MatrixExtra[];
  quantityOf: QuantityOf;
  onChange: QuantityChange;
}

function MatrixHeading({ headingId, count }: { headingId: string; count: number }) {
  const { translate } = useAmendmentText();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h3 id={headingId} className="text-lg font-semibold text-gray-900">
          {translate('extrasStep.matrixTitle')}
        </h3>
        <p className="text-sm text-gray-600">{translate('extrasStep.matrixHint')}</p>
      </div>
      <p className="text-sm whitespace-nowrap text-gray-600">
        {translate('extrasStep.pilgrimCount', { count })}
      </p>
    </div>
  );
}

function MatrixTable({ headingId, ...props }: ExtrasMatrixProps & { headingId: string }) {
  const { translate } = useAmendmentText();
  return (
    <div
      role="region"
      aria-labelledby={headingId}
      data-testid="extras-matrix-scroll"
      className="max-h-[60vh] overflow-auto rounded-lg border border-gray-200"
    >
      <table aria-labelledby={headingId} className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky start-0 top-0 z-30 border-e border-b border-gray-200 bg-white px-3 py-3 text-start align-top text-sm font-medium text-gray-700"
            >
              {translate('extrasStep.extraColumn')}
            </th>
            {props.persons.map((person) => (
              <PilgrimColumnHeader key={person.key} name={person.name} />
            ))}
          </tr>
        </thead>
        <tbody>
          {props.extras.map((extra) => (
            <ExtraRow key={extra.code} {...props} extra={extra} />
          ))}
          <TotalsRow {...props} />
        </tbody>
      </table>
    </div>
  );
}

export default function ExtrasMatrix(props: ExtrasMatrixProps) {
  const { translate } = useAmendmentText();
  const headingId = useId();
  const bookingTotal = sumQuantities(
    props.persons.map((person) => personTotal(person.key, props.extras, props.quantityOf)),
  );
  return (
    <div className="space-y-3">
      <MatrixHeading headingId={headingId} count={props.persons.length} />
      <MatrixTable headingId={headingId} {...props} />
      <p className="text-end text-sm text-gray-700">
        {translate('extrasStep.bookingTotal', { count: bookingTotal })}
      </p>
    </div>
  );
}
