'use client';

import { useEffect, useState } from 'react';

import {
  type BookedExtraAssignment,
  buildAssignmentPayloads,
  buildInitialQuantities,
  changeQuantity,
  type ExtraAssignmentPayload,
  type ExtraQuantities,
  findIncompleteExtras,
  withRecordedMaximum,
} from '@/lib/booking-extras/extras-assignment';
import {
  EXTRAS_SAVED_MESSAGE,
  findChangedExtras,
  organizerExtrasErrorMessage,
} from '@/lib/booking-extras/organizer-extras-edit';
import {
  useBookingExtrasAssignment,
  useSaveExtraAssignment,
} from '@/hooks/queries/useBookedExtras';

/** Saves each payload in turn; returns the Dutch error message of the first failure, or null. */
async function savePayloads(
  payloads: ExtraAssignmentPayload[],
  saveOne: (variables: { payload: ExtraAssignmentPayload }) => Promise<unknown>,
): Promise<string | null> {
  try {
    for (const payload of payloads) {
      await saveOne({ payload });
    }
    return null;
  } catch (error) {
    return organizerExtrasErrorMessage(error instanceof Error ? error.message : '');
  }
}

function useExtrasMessages() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const clearMessages = () => {
    setErrorMessage(null);
    setSavedMessage(null);
  };
  return { errorMessage, savedMessage, setErrorMessage, setSavedMessage, clearMessages };
}

/** The entered quantities, restarted whenever the booked extras are (re)loaded. */
function useExtraQuantities(
  loaded: BookedExtraAssignment[] | undefined,
  extras: BookedExtraAssignment[],
) {
  const [quantities, setQuantities] = useState<ExtraQuantities>({});

  useEffect(() => {
    setQuantities(buildInitialQuantities(loaded ?? []));
  }, [loaded]);

  const step = (extraCode: string, pilgrimId: string, delta: 1 | -1) => {
    const extra = extras.find((candidate) => candidate.extra_code === extraCode);
    if (!extra) {
      return false;
    }
    const { booked_quantity: bookedQuantity, max_per_person: maxPerPerson } = extra;
    const change = { extraCode, pilgrimId, delta, bookedQuantity, maxPerPerson };
    setQuantities((current) => changeQuantity(current, change));
    return true;
  };
  const restart = () => setQuantities(buildInitialQuantities(extras));

  return { quantities, step, restart };
}

/** Editing state of one booking's extras: entered quantities, validation and save. */
export function useBookingExtrasEditing(
  bookingId: string,
  tripId: string | undefined,
  extrasSelection?: unknown,
) {
  const extrasQuery = useBookingExtrasAssignment(bookingId);
  const saveAssignment = useSaveExtraAssignment(bookingId, tripId);
  const extras = withRecordedMaximum(extrasQuery.data ?? [], extrasSelection);
  const { quantities, step, restart } = useExtraQuantities(extrasQuery.data, extras);
  const { errorMessage, savedMessage, setErrorMessage, setSavedMessage, clearMessages } =
    useExtrasMessages();

  const changedCodes = findChangedExtras(extras, quantities);

  const change = (extraCode: string, pilgrimId: string, delta: 1 | -1) => {
    if (step(extraCode, pilgrimId, delta)) {
      setSavedMessage(null);
    }
  };

  const reset = () => {
    clearMessages();
    restart();
  };

  const save = async (): Promise<boolean> => {
    clearMessages();
    const payloads = buildAssignmentPayloads(extras, quantities).filter((payload) =>
      changedCodes.includes(payload.extra_code),
    );
    const failure = await savePayloads(payloads, saveAssignment.mutateAsync);
    setErrorMessage(failure);
    if (!failure) {
      setSavedMessage(EXTRAS_SAVED_MESSAGE);
    }
    return !failure;
  };

  return {
    extras,
    quantities,
    errorMessage,
    savedMessage,
    isSaving: saveAssignment.isPending,
    hasIncompleteExtras: findIncompleteExtras(extras, quantities).length > 0,
    hasChanges: changedCodes.length > 0,
    change,
    reset,
    save,
  };
}
