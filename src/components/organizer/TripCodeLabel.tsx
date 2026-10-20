interface TripCodeLabelProps {
  tripCode: string | null | undefined;
}

/** Shows the generated trip code under the trip name on the detail page. */
export default function TripCodeLabel({ tripCode }: TripCodeLabelProps) {
  if (!tripCode) {
    return null;
  }
  return (
    <p className="mb-4 text-base text-gray-600">
      <span className="font-medium">Reiscode:</span>{' '}
      <span className="font-mono text-gray-900">{tripCode}</span>
    </p>
  );
}
