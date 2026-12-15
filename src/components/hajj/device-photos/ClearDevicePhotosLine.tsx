'use client';

import { LINK_BUTTON } from '@/lib/utils/hajj-registration-ui';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

/** "Foto's van dit apparaat wissen": removes every ready file of this season from this device. */
export default function ClearDevicePhotosLine({ onClear }: { onClear: () => void }) {
  const copy = useHajjCopy();
  const confirmAndClear = () => {
    if (window.confirm(copy('devicePhotos.clear.confirm'))) {
      onClear();
    }
  };
  return (
    <p className="text-sm text-[var(--hajj-muted)]">
      <button type="button" className={LINK_BUTTON} onClick={confirmAndClear}>
        {copy('devicePhotos.clear.link')}
      </button>
    </p>
  );
}
