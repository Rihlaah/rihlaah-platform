'use client';

import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

interface AddedPhotoProps {
  fileName: string;
  imageAlt: string;
  // A local object URL of the file on this device; null when this device no longer has it.
  previewUrl: string | null;
  onReplace: () => void;
}

// A ready photo: thumbnail, "Toegevoegd", the same file to keep for Nusuk, and a way to redo it.
export default function AddedPhoto({ fileName, imageAlt, previewUrl, onReplace }: AddedPhotoProps) {
  const copy = useHajjCopy();
  return (
    <div className="flex flex-wrap items-center gap-4">
      {previewUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- a local blob preview, not a page image
        <img
          src={previewUrl}
          alt={imageAlt}
          className="ph-no-capture h-24 w-auto rounded-md border border-[var(--hajj-line)]"
        />
      )}
      <p role="status" className="font-medium text-green-800">
        ✓ {copy('devicePhotos.added')}
      </p>
      {previewUrl && (
        <a href={previewUrl} download={fileName} className={SECONDARY_BUTTON}>
          {copy('photo.review.download')}
        </a>
      )}
      <button type="button" className={SECONDARY_BUTTON} onClick={onReplace}>
        {copy('photo.chooseOther')}
      </button>
    </div>
  );
}
