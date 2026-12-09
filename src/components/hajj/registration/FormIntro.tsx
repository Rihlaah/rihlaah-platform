import { FIELD_BOX } from '@/lib/utils/hajj-registration-ui';
import { HajjText } from '@/components/hajj/shell/HajjCopy';
import HajjInfoIcon from '@/components/hajj/shell/HajjInfoIcon';

/** The notice above the form: a cream box with a round "i", as on the booking page. */
export default function FormIntro() {
  return (
    <div className={`${FIELD_BOX} flex items-center gap-4 rounded-xl px-5 py-4 md:gap-6`}>
      <HajjInfoIcon />
      <p className="text-base leading-6 text-[var(--hajj-muted)]">
        <HajjText
          formal="Vul uw naam in zoals in uw paspoort. Alle vragen zijn verplicht, tenzij er optioneel staat."
          informal="Vul je naam in zoals in je paspoort. Alle vragen zijn verplicht, tenzij er optioneel bij staat."
        />
      </p>
    </div>
  );
}
