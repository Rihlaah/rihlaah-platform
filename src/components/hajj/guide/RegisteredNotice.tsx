'use client';

import { type HajjPhotoField, missingPhotosKey } from '@/lib/hajj-photo/unsent-photos';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { HajjText } from '@/components/hajj/shell/HajjCopy';

// Card #683: shown above step 2 right after registering, so the visitor sees the registration
// went through while the guide moves on. Step 1 keeps the full confirmation.
export default function RegisteredNotice({
  registrationNumber,
  missingPhotos,
}: {
  registrationNumber: string;
  missingPhotos?: HajjPhotoField[];
}) {
  const missing = missingPhotosKey(missingPhotos);
  return (
    <p
      role="status"
      className="mb-4 rounded-xl bg-[var(--hajj-surface-deep)] px-4 py-3 text-[15px] text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[10px]"
    >
      <span className={HEADING_WEIGHT}>
        <HajjText id="guide.registered.title" />
      </span>{' '}
      <HajjText id="guide.registered.number" />{' '}
      <bdi className={HEADING_WEIGHT} data-ph-mask>
        {registrationNumber}
      </bdi>
      . <HajjText id="guide.registered.email" />
      {missing && (
        <>
          {' '}
          <HajjText id={`registration.confirmation.missing.${missing}`} />
        </>
      )}
    </p>
  );
}
