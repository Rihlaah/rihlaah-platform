'use client';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { useGuideRegistration } from '@/components/hajj/guide/GuideRegistrationContext';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';
import { useCompanionPhotoBlocks } from '@/hooks/hajj-photo/useCompanionPhotoBlocks';
import { type DevicePhotosController, useDevicePhotos } from '@/hooks/hajj-photo/useDevicePhotos';
import { useAppLocale } from '@/hooks/useAppLocale';

import ClearDevicePhotosLine from './ClearDevicePhotosLine';
import PersonPhotos from './PersonPhotos';

export interface TravellerPhotosProps {
  orgSlug: string;
  seasonSlug: string;
  organizationName: string;
  maxPersons: number;
}

function SectionIntro({ isPersistent }: { isPersistent: boolean }) {
  const copy = useHajjCopy();
  return (
    <div className="flex flex-col gap-3">
      <h4 id="hajj-traveller-photos-title" className={CARD_TITLE_SECTION}>
        {copy('devicePhotos.title')}
      </h4>
      <p className="text-[15px]">{copy('devicePhotos.intro')}</p>
      {!isPersistent && (
        <p role="status" className={FIELD_WARNING}>
          {copy('devicePhotos.notKept')}
        </p>
      )}
    </div>
  );
}

function RemoveCompanionButton({ number, onRemove }: { number: number; onRemove: () => void }) {
  const copy = useHajjCopy();
  return (
    <button type="button" className={SECONDARY_BUTTON} onClick={onRemove}>
      {copy('devicePhotos.companion.remove', { number })}
    </button>
  );
}

function confirmRemoval(
  devicePhotos: DevicePhotosController,
  number: number,
  message: string,
): boolean {
  const hasFiles = Object.keys(devicePhotos.photos[number] ?? {}).length > 0;
  return !hasFiles || window.confirm(message);
}

interface CompanionBlocksProps {
  blocks: ReturnType<typeof useCompanionPhotoBlocks>;
  devicePhotos: DevicePhotosController;
}

// "Medereiziger 1" .. "Medereiziger N", each optional, and the button for one more.
function CompanionBlocks({ blocks, devicePhotos }: CompanionBlocksProps) {
  const copy = useHajjCopy();
  return (
    <>
      {blocks.numbers.map((number) => (
        <PersonPhotos
          key={number}
          personIndex={number}
          title={copy('devicePhotos.companion.title', { number })}
          intro={copy('devicePhotos.companion.intro')}
          files={devicePhotos.photos[number] ?? {}}
          onSave={devicePhotos.save}
          action={
            blocks.isRemovable(number) && (
              <RemoveCompanionButton
                number={number}
                onRemove={() =>
                  confirmRemoval(
                    devicePhotos,
                    number,
                    copy('devicePhotos.companion.confirmRemove', { number }),
                  ) && void blocks.removeLast()
                }
              />
            )
          }
        />
      ))}
      {blocks.canAdd && (
        <button type="button" className={`${SECONDARY_BUTTON} self-start`} onClick={blocks.add}>
          {copy('devicePhotos.companion.add')}
        </button>
      )}
    </>
  );
}

/**
 * Guide step 2 (card #683, round 3): the main booker's own files from step 1, then one optional
 * block per co-traveller. Every file stays on this device; nothing here is uploaded.
 */
export default function TravellerPhotos(props: TravellerPhotosProps) {
  const copy = useHajjCopy();
  const locale = useAppLocale();
  const { registrationNumber, companionCount } = useGuideRegistration();
  const devicePhotos = useDevicePhotos(props);
  const blocks = useCompanionPhotoBlocks({
    announced: companionCount ?? 0,
    maximum: maxCompanionsOf(props),
    devicePhotos,
  });
  if (!devicePhotos.isLoaded) {
    return <p role="status">{copy('devicePhotos.loading')}</p>;
  }
  const { photos, save } = devicePhotos;
  const hasFiles = Object.keys(photos).length > 0;
  // After registering, a new own photo only replaces the copy on this device.
  const ownNote = registrationNumber
    ? copy('devicePhotos.own.note', {
        name: isolateLeftToRight(props.organizationName, locale),
      })
    : null;
  return (
    <section
      aria-labelledby="hajj-traveller-photos-title"
      className="flex flex-col gap-6"
      data-testid="hajj-traveller-photos"
    >
      <SectionIntro isPersistent={devicePhotos.isPersistent} />
      <PersonPhotos
        personIndex={MAIN_BOOKER_PERSON_INDEX}
        title={copy('devicePhotos.own.title')}
        files={photos[MAIN_BOOKER_PERSON_INDEX] ?? {}}
        editingNote={ownNote}
        onSave={save}
      />
      <CompanionBlocks blocks={blocks} devicePhotos={devicePhotos} />
      {hasFiles && <ClearDevicePhotosLine onClear={() => void blocks.clearAll()} />}
    </section>
  );
}
