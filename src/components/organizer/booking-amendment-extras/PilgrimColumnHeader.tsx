import { pilgrimInitials } from '@/lib/booking-amendment/extras-matrix';

/** Card #650 round 3: the header of one pilgrim column, an initials avatar over the name. */
export default function PilgrimColumnHeader({ name }: { name: string }) {
  return (
    <th
      scope="col"
      className="sticky top-0 z-20 min-w-32 border-b border-gray-200 bg-white px-2 py-3 text-center align-top"
    >
      <span
        aria-hidden="true"
        data-ph-mask
        className="mx-auto mb-2 flex size-10 items-center justify-center rounded-full bg-yellow-100 text-sm font-semibold text-gray-900"
      >
        {pilgrimInitials(name)}
      </span>
      <span className="block text-sm font-medium break-words text-gray-900" data-ph-mask>
        {name}
      </span>
    </th>
  );
}
