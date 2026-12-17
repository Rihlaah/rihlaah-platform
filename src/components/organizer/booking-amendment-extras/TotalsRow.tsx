import { personTotal } from '@/lib/booking-amendment/extras-matrix';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { ROW_HEADER_CLASSES } from './ExtraRow';

import type { MatrixExtra, MatrixPerson, QuantityOf } from '@/lib/booking-amendment/extras-matrix';

/** Card #650 round 3: the last row of the matrix, how many extras each pilgrim gets. */
export default function TotalsRow(props: {
  persons: MatrixPerson[];
  extras: MatrixExtra[];
  quantityOf: QuantityOf;
}) {
  const { translate } = useAmendmentText();
  return (
    <tr>
      <th scope="row" className={`${ROW_HEADER_CLASSES} font-semibold`}>
        {translate('extrasStep.totalRow')}
      </th>
      {props.persons.map((person) => (
        <td key={person.key} className="px-2 py-3 text-center font-semibold text-gray-900">
          {personTotal(person.key, props.extras, props.quantityOf)}
        </td>
      ))}
    </tr>
  );
}
