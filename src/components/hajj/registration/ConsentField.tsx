import { GOLD_CHECKBOX } from '@/lib/utils/hajj-guide-styles';
import { FIELD_BOX, FIELD_ERROR, hajjErrorId, hajjFieldId } from '@/lib/utils/hajj-registration-ui';

interface ConsentFieldProps {
  checked: boolean;
  error?: string;
  organizationName: string;
  privacyUrl: string;
  onChange: (checked: boolean) => void;
}

/** The required consent, with the link to the privacy statement. */
export default function ConsentField(props: ConsentFieldProps) {
  return (
    <div>
      <label
        className={`${FIELD_BOX} flex min-h-11 cursor-pointer items-start gap-3 text-[15px] text-[var(--hajj-ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)] has-[[aria-invalid=true]]:border-red-700`}
      >
        <input
          id={hajjFieldId('consent')}
          type="checkbox"
          checked={props.checked}
          onChange={(event) => props.onChange(event.target.checked)}
          aria-invalid={props.error ? true : undefined}
          aria-describedby={props.error ? hajjErrorId('consent') : undefined}
          className={GOLD_CHECKBOX}
        />
        <span>
          Ik geef {props.organizationName} toestemming om deze gegevens en foto’s te gebruiken voor
          mijn aanmelding voor de hadj. Lees het{' '}
          <a
            href={props.privacyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            privacybeleid
          </a>
          .
        </span>
      </label>
      {props.error && (
        <p id={hajjErrorId('consent')} className={FIELD_ERROR}>
          {props.error}
        </p>
      )}
    </div>
  );
}
