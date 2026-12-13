'use client';

import { MAIN_BOOKER_PERSON_INDEX } from '@/lib/hajj-photo/nusuk-photo-rules';
import { SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { maxCompanionsOf } from '@/lib/validations/hajj-registration-rules';
import { useGuideRegistration } from '@/components/hajj/guide/GuideRegistrationContext';
import { HajjText, useHajjCopy } from '@/components/hajj/shell/HajjCopy';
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
      <h4 id="hajj-traveller-photos-title" className={CARD_TITLE_SECTION}>
        Foto’s per persoon
      </h4>
      <p className="text-[15px]">
        <HajjText
          formal="Wat u hier maakt, blijft op dit apparaat; wij ontvangen deze bestanden niet. Met ‘Deze foto gebruiken’ wordt het bestand ook op uw apparaat opgeslagen."
          informal="Deze foto’s blijven op dit apparaat; we ontvangen ze niet. Met ‘Deze foto gebruiken’ sla je het bestand ook op je apparaat op."
        />
      </p>
      {!isPersistent && (
        <p role="status" className={FIELD_WARNING}>
          <HajjText
            formal={NOT_KEPT_NOTICE}
            informal="Deze browser kan je foto’s hier niet bewaren na het herladen van de pagina. De bestanden die je al op je apparaat hebt opgeslagen, blijven wel staan."
          />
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
          title={`Medereiziger ${number}`}
          intro={copy(COMPANION_INTRO, 'Niet verplicht: je mag dit blok overslaan.')}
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
                    copy(
                      `Wilt u medereiziger ${number} en de foto’s verwijderen?`,
                      `Wil je medereiziger ${number} en de foto’s verwijderen?`,
                    ),
                  ) && void blocks.removeLast()
                }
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
  const copy = useHajjCopy();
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
    ? copy(
        `Uw aanmelding bij ${props.organizationName} verandert hierdoor niet.`,
        `Je aanmelding bij ${props.organizationName} verandert hierdoor niet.`,
      )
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
        title={copy('Uw eigen foto’s', 'Je eigen foto’s')}
        files={photos[MAIN_BOOKER_PERSON_INDEX] ?? {}}
        editingNote={ownNote}
        onSave={save}
      />
      <CompanionBlocks blocks={blocks} devicePhotos={devicePhotos} />
      {hasFiles && <ClearDevicePhotosLine onClear={() => void blocks.clearAll()} />}
    </section>
  );
}
