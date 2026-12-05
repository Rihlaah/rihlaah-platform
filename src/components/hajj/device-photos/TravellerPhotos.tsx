'use client';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { HEADING_WEIGHT } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { useGuideRegistration } from '@/components/hajj/guide/GuideRegistrationContext';
import { useCompanionPhotoBlocks } from '@/hooks/hajj-photo/useCompanionPhotoBlocks';
import { type DevicePhotosController, useDevicePhotos } from '@/hooks/hajj-photo/useDevicePhotos';

import ClearDevicePhotosLine from './ClearDevicePhotosLine';
import PersonPhotos from './PersonPhotos';

export interface TravellerPhotosProps {
  orgSlug: string;
  seasonSlug: string;
  organizationName: string;
  maxPersons: number;
}

const COMPANION_INTRO = 'Niet verplicht: u kunt dit blok overslaan.';
const NOT_KEPT_NOTICE =
  'Deze browser kan de foto’s hier niet bewaren: na het herladen van de pagina staan ze hier niet meer. De bestanden die al op uw apparaat zijn opgeslagen, blijven staan.';

function SectionIntro({ isPersistent }: { isPersistent: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <h4
        id="hajj-traveller-photos-title"
        className={`text-xl ${HEADING_WEIGHT} text-[var(--hajj-ink)]`}
      >
        Foto’s per persoon
      </h4>
      <p className="text-[15px]">
        Wat u hier maakt, blijft op dit apparaat; wij ontvangen deze bestanden niet. Met ‘Deze foto
        gebruiken’ wordt het bestand ook op uw apparaat opgeslagen.
      </p>
      {!isPersistent && (
        <p role="status" className={FIELD_WARNING}>
          {NOT_KEPT_NOTICE}
        </p>
      )}
    </div>
  );
}

function RemoveCompanionButton({ number, onRemove }: { number: number; onRemove: () => void }) {
  return (
    <button type="button" className={SECONDARY_BUTTON} onClick={onRemove}>
      Medereiziger {number} verwijderen
    </button>
  );
}

function confirmRemoval(devicePhotos: DevicePhotosController, number: number): boolean {
  const hasFiles = Object.keys(devicePhotos.photos[number] ?? {}).length > 0;
  return !hasFiles || window.confirm(`Wilt u medereiziger ${number} en de foto’s verwijderen?`);
}

interface CompanionBlocksProps {
  blocks: ReturnType<typeof useCompanionPhotoBlocks>;
  devicePhotos: DevicePhotosController;
}

// "Medereiziger 1" .. "Medereiziger N", each optional, and the button for one more.
function CompanionBlocks({ blocks, devicePhotos }: CompanionBlocksProps) {
  return (
    <>
      {blocks.numbers.map((number) => (
        <PersonPhotos
          key={number}
          personIndex={number}
          title={`Medereiziger ${number}`}
          intro={COMPANION_INTRO}
          files={devicePhotos.photos[number] ?? {}}
          onSave={devicePhotos.save}
          action={
            blocks.isRemovable(number) && (
              <RemoveCompanionButton
                number={number}
                onRemove={() => confirmRemoval(devicePhotos, number) && void blocks.removeLast()}
              />
            )
          }
        />
      ))}
      {blocks.canAdd && (
        <button type="button" className={`${SECONDARY_BUTTON} self-start`} onClick={blocks.add}>
          + Nog een medereiziger toevoegen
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
  const { registrationNumber, companionCount } = useGuideRegistration();
  const devicePhotos = useDevicePhotos(props);
  const blocks = useCompanionPhotoBlocks({
    announced: companionCount ?? 0,
    maximum: maxCompanionsOf(props),
    devicePhotos,
  });
  if (!devicePhotos.isLoaded) {
    return <p role="status">De foto’s worden geladen…</p>;
  }
  const { photos, save } = devicePhotos;
  const hasFiles = Object.keys(photos).length > 0;
  // After registering, a new own photo only replaces the copy on this device.
  const ownNote = registrationNumber
    ? `Uw aanmelding bij ${props.organizationName} verandert hierdoor niet.`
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
        title="Uw eigen foto’s"
        files={photos[MAIN_BOOKER_PERSON_INDEX] ?? {}}
        editingNote={ownNote}
        onSave={save}
      />
      <CompanionBlocks blocks={blocks} devicePhotos={devicePhotos} />
      {hasFiles && <ClearDevicePhotosLine onClear={() => void blocks.clearAll()} />}
    </section>
  );
}
