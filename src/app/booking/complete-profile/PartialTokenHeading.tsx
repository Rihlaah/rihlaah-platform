interface PartialTokenHeadingProps {
  names: string[];
}

/** Card #647: a partial link asks for the data of a few persons only. */
export default function PartialTokenHeading({ names }: PartialTokenHeadingProps) {
  return (
    <h2
      data-testid="partial-token-heading"
      className="mb-6 text-2xl font-semibold break-words text-gray-900"
    >
      Vul de gegevens in van: {names.join(', ')}
    </h2>
  );
}
