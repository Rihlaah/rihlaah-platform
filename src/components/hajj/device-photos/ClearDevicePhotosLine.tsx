'use client';

import { LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

const CONFIRM_TEXT =
  'Wilt u de foto’s op deze pagina wissen? Bestanden die al op uw apparaat zijn opgeslagen, blijven staan.';

/** "Foto's van dit apparaat wissen": removes every ready file of this season from this device. */
export default function ClearDevicePhotosLine({ onClear }: { onClear: () => void }) {
  const copy = useHajjCopy();
  const confirmAndClear = () => {
    if (
      window.confirm(
        copy(
          CONFIRM_TEXT,
          'Wil je de foto’s op deze pagina wissen? Bestanden die al op je apparaat zijn opgeslagen, blijven staan.',
        ),
      )
    ) {
      onClear();
    }
  };
  return (
    <p className="text-sm text-[var(--hajj-muted)]">
      <button type="button" className={LINK_BUTTON} onClick={confirmAndClear}>
        Foto’s van dit apparaat wissen
      </button>
    </p>
  );
}
