'use client';

import { useCallback, useMemo, useState } from 'react';

import { isRoomlessPilgrim, withoutUnfitRooms } from './room-question';

import type { BookingPilgrim, PilgrimFormData } from './CompleteProfilePilgrimCard';
import type { RoomQuestion } from './room-question';
import type { RoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import type { PersonTypeConfig } from '@/lib/types/person-type';

type FormDataById = Record<string, PilgrimFormData>;

export type ReloadRoomOffer = (token: string) => Promise<RoomOffer | null>;

interface RoomQuestionInput {
  token: string;
  initialOffer: RoomOffer;
  reload: ReloadRoomOffer | undefined;
  pilgrims: BookingPilgrim[];
  personTypes: PersonTypeConfig[];
  setFormData: (updater: (previous: FormDataById) => FormDataById) => void;
}

async function readAgain(reload: ReloadRoomOffer, token: string): Promise<RoomOffer | null> {
  try {
    return await reload(token);
  } catch (error) {
    console.error('[complete-profile] could not reload the booked rooms', error);
    return null;
  }
}

/** Card #865: the room question, and reading the rooms again after a refused save. */
export function useRoomQuestion(input: RoomQuestionInput) {
  const { token, initialOffer, reload, pilgrims, personTypes, setFormData } = input;
  const [offer, setOffer] = useState(initialOffer);
  const question: RoomQuestion = useMemo(
    () => ({
      offer,
      bedPilgrimIds: pilgrims
        .filter((pilgrim) => !isRoomlessPilgrim(pilgrim, personTypes))
        .map((pilgrim) => pilgrim.id),
    }),
    [offer, pilgrims, personTypes],
  );
  const refreshRooms = useCallback(async () => {
    const fresh = reload ? await readAgain(reload, token) : null;
    if (fresh) {
      setOffer(fresh);
      const next = { offer: fresh, bedPilgrimIds: question.bedPilgrimIds };
      setFormData((previous) => withoutUnfitRooms(next, previous));
    }
  }, [reload, token, question.bedPilgrimIds, setFormData]);
  return { question, refreshRooms };
}
