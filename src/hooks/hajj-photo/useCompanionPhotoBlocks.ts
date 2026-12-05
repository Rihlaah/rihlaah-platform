'use client';

// Card #683 (round 3): the co-traveller blocks of guide step 2: as many as announced, plus the ones
// added by hand ("Nog een medereiziger toevoegen"), up to the season's maximum.

import { useCallback, useState } from 'react';

import {
  companionBlockCount,
  highestPersonIndexOf,
  isRemovableCompanionBlock,
} from '@/lib/hajj-photo/companion-photo-blocks';

import type { DevicePhotosController } from './useDevicePhotos';

interface CompanionPhotoBlocksInput {
  announced: number;
  maximum: number;
  devicePhotos: DevicePhotosController;
}

export function useCompanionPhotoBlocks({
  announced,
  maximum,
  devicePhotos,
}: CompanionPhotoBlocksInput) {
  const [addedByHand, setAddedByHand] = useState(0);
  const highestWithFiles = highestPersonIndexOf(Object.keys(devicePhotos.photos).map(Number));
  const count = companionBlockCount({ announced, addedByHand, highestWithFiles, maximum });
  const { removePerson, clear } = devicePhotos;

  const add = useCallback(() => setAddedByHand(Math.min(count + 1, maximum)), [count, maximum]);
  const removeLast = useCallback(async () => {
    await removePerson(count);
    setAddedByHand(count - 1);
  }, [count, removePerson]);
  const clearAll = useCallback(async () => {
    await clear();
    setAddedByHand(0);
  }, [clear]);

  return {
    numbers: Array.from({ length: count }, (_, index) => index + 1),
    canAdd: count < maximum,
    isRemovable: (companionNumber: number) =>
      isRemovableCompanionBlock(companionNumber, { count, announced }),
    add,
    removeLast,
    clearAll,
  };
}
