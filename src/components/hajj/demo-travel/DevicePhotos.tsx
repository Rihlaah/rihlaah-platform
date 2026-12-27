'use client';

// Step 2: the Nusuk photos per person. They stay on this device and are saved as a file as well.

import { downloadFile } from '@/lib/hajj-photo/download-file';
import { nusukPersonFileName } from '@/lib/hajj-photo/nusuk-photo-rules';
import { useCompanionPhotoBlocks } from '@/hooks/hajj-photo/useCompanionPhotoBlocks';

import { HajjIcon } from './HajjIcon';
import { PhotoSlot } from './PhotoSlot';
import { TravellerPhoto } from './PhotoSubject';

import type { DevicePhotosController } from '@/hooks/hajj-photo/useDevicePhotos';

const KINDS = ['pasfoto', 'passport'] as const;

function PersonPhotos(props: { personIndex: number; devicePhotos: DevicePhotosController }) {
  const { personIndex, devicePhotos } = props;
  // Person 0 is the reader; every other block is a fellow traveller.
  return (
    <TravellerPhoto value={personIndex > 0}>
      <div className="h-photos">
        {KINDS.map((kind) => {
          const file = devicePhotos.photos[personIndex]?.[kind] ?? null;
          return (
            <PhotoSlot
              key={kind}
              kind={kind}
              isOptional={personIndex > 0}
              isReady={!!file}
              file={file}
              onUse={async (ready) => {
                await devicePhotos.save({ personIndex, kind, file: ready });
                downloadFile(ready, nusukPersonFileName(kind, personIndex));
                return null;
              }}
            />
          );
        })}
      </div>
    </TravellerPhoto>
  );
}

interface DevicePhotosProps {
  announced: number;
  maximum: number;
  devicePhotos: DevicePhotosController;
}

export function DevicePhotos({ announced, maximum, devicePhotos }: DevicePhotosProps) {
  const blocks = useCompanionPhotoBlocks({ announced, maximum, devicePhotos });
  return (
    <section className="h-dev">
      <h4 className="h-block">Foto’s per persoon</h4>
      <p className="text-muted">
        Wat je hier maakt, blijft op dit apparaat; wij ontvangen deze bestanden niet. Met ‘Deze foto
        gebruiken’ wordt het bestand ook op je apparaat opgeslagen.
      </p>
      {!devicePhotos.isPersistent && (
        <p className="h-hint">
          Deze browser kan de foto’s hier niet bewaren: na het herladen van de pagina staan ze hier
          niet meer.
        </p>
      )}
      <div className="h-person">
        <h5 className="h-person__t">Je eigen foto’s</h5>
        <p className="h-hint">Je aanmelding bij Demo Travel verandert hierdoor niet.</p>
        <PersonPhotos personIndex={0} devicePhotos={devicePhotos} />
      </div>
      {blocks.numbers.map((number) => (
        <div className="h-person" key={number}>
          <div className="h-person__h">
            <h5 className="h-person__t">{`Medereiziger ${number}`}</h5>
            {blocks.isRemovable(number) && (
              <button
                type="button"
                className="btn-text btn-text--sm"
                aria-label={`Medereiziger ${number} verwijderen`}
                onClick={() => void blocks.removeLast()}
              >
                Verwijderen
              </button>
            )}
          </div>
          <p className="h-hint">Niet verplicht: je kunt dit blok overslaan.</p>
          <PersonPhotos personIndex={number} devicePhotos={devicePhotos} />
        </div>
      ))}
      {blocks.canAdd && (
        <div className="actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={blocks.add}>
            <HajjIcon name="plus" />
            Nog een medereiziger toevoegen
          </button>
        </div>
      )}
    </section>
  );
}
