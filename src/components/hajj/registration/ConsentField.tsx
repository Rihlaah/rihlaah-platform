import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { CONSENT_BOX, GOLD_CHECKBOX } from '@/lib/utils/hajj-guide-styles';
import { FIELD_ERROR, hajjErrorId, hajjFieldId } from '@/lib/utils/hajj-registration-ui';
import { useAppLocale } from '@/hooks/useAppLocale';

interface ConsentFieldProps {
  checked: boolean;
  error?: string;
  organizationName: string;
  privacyUrl: string;
  onChange: (checked: boolean) => void;
}

/** The required consent, with the link to the privacy statement. */
export default function ConsentField(props: ConsentFieldProps) {
  const translate = useTranslations('hajj.public.registration');
  const locale = useAppLocale();
  return (
    <div>
      <label className={CONSENT_BOX}>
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
          {translate.rich('consent', {
            name: isolateLeftToRight(props.organizationName, locale),
            privacy: (chunks) => (
              <a
                href={props.privacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline"
              >
                {chunks}
              </a>
            ),
          })}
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
