'use client';

// Card #683 (round 3): the ready Nusuk files of one season on this device (device-photo-store.ts),
// kept in step with every change made in another part of the page.

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  clearDevicePhotos,
  type DevicePhoto,
  type DevicePhotos,
  type DevicePhotoScope,
  isDevicePhotoStorePersistent,
  loadDevicePhotos,
  removeDevicePhotos,
  saveDevicePhoto,
  subscribeToDevicePhotos,
} from '@/lib/hajj-photo/device-photo-store';

export function useDevicePhotos({ orgSlug, seasonSlug }: DevicePhotoScope) {
  const scope = useMemo(() => ({ orgSlug, seasonSlug }), [orgSlug, seasonSlug]);
  const [photos, setPhotos] = useState<DevicePhotos>({});
  const [isLoaded, setIsLoaded] = useState(false);
  const [isPersistent, setIsPersistent] = useState(true);

  useEffect(() => {
    let isCurrent = true;
    const reload = async () => {
      const loaded = await loadDevicePhotos(scope);
      const persistent = await isDevicePhotoStorePersistent();
      if (isCurrent) {
        setPhotos(loaded);
        setIsPersistent(persistent);
        setIsLoaded(true);
      }
    };
    void reload();
    const unsubscribe = subscribeToDevicePhotos(() => void reload());
    return () => {
      isCurrent = false;
      unsubscribe();
    };
  }, [scope]);

  const save = useCallback((photo: DevicePhoto) => saveDevicePhoto(scope, photo), [scope]);
  const removePerson = useCallback(
    (personIndex: number) => removeDevicePhotos(scope, [personIndex]),
    [scope],
  );
  const clear = useCallback(() => clearDevicePhotos(scope), [scope]);

  return { photos, isLoaded, isPersistent, save, removePerson, clear };
}

export type DevicePhotosController = ReturnType<typeof useDevicePhotos>;
