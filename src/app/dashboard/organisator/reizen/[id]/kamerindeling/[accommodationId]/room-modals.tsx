'use client';

import { useTranslations } from 'next-intl';

import { buildRoomRemovalMessage } from '@/lib/helpers/room-removal-message';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useLeftToRight } from '@/hooks/useMoney';

import {
  type AccommodationOption,
  type RoomManagementHandlers,
  type RoomManagementState,
} from './use-room-management';

interface CopyAccommodationModalContentProps {
  availableAccommodations: AccommodationOption[];
  selectedSourceAccommodation: string;
  copying: boolean;
  onSelect: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

interface CopySourceOptionProps {
  accommodation: AccommodationOption;
  checked: boolean;
  onSelect: (value: string) => void;
}

function CopySourceOption({ accommodation, checked, onSelect }: CopySourceOptionProps) {
  const translate = useTranslations('trips.rooms.copy');
  return (
    <label className="flex cursor-pointer items-center space-x-4 rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50 rtl:space-x-reverse">
      <input
        type="radio"
        name="sourceAccommodation"
        value={accommodation.id}
        checked={checked}
        onChange={(e) => onSelect(e.target.value)}
        className="h-5 w-5 text-yellow-500"
      />
      <div className="flex-1">
        <div className="text-lg font-semibold text-gray-800">{accommodation.city}</div>
        <div className="text-gray-600">
          <bdi>{accommodation.hotel_name}</bdi>
        </div>
        <div className="text-sm text-gray-500">
          {translate('roomTypesAvailable', { count: accommodation.roomTypeCounts })}
        </div>
      </div>
    </label>
  );
}

interface CopyActionsProps {
  confirmDisabled: boolean;
  copying: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function CopyActions({ confirmDisabled, copying, onCancel, onConfirm }: CopyActionsProps) {
  const translateCommon = useTranslations('common');
  return (
    <div className="flex justify-center space-x-4 rtl:space-x-reverse">
      <button
        onClick={onCancel}
        disabled={copying}
        className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
      >
        {translateCommon('actions.cancel')}
      </button>
      <button
        onClick={onConfirm}
        disabled={confirmDisabled}
        className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translateCommon('actions.continue')}
      </button>
    </div>
  );
}

function CopyAccommodationModalContent({
  availableAccommodations,
  selectedSourceAccommodation,
  copying,
  onSelect,
  onCancel,
  onConfirm,
}: CopyAccommodationModalContentProps) {
  const translate = useTranslations('trips.rooms.copy');
  return (
    <div>
      <p className="mb-6 text-center text-gray-600">{translate('intro')}</p>

      {availableAccommodations.length === 0 ? (
        <p className="py-8 text-center text-gray-500">{translate('none')}</p>
      ) : (
        <div className="mb-8 space-y-4">
          {availableAccommodations.map((acc) => (
            <CopySourceOption
              key={acc.id}
              accommodation={acc}
              checked={selectedSourceAccommodation === acc.id}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}

      <CopyActions
        confirmDisabled={copying || !selectedSourceAccommodation}
        copying={copying}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    </div>
  );
}

interface PageModalsProps {
  state: RoomManagementState;
  handlers: RoomManagementHandlers;
  /** Card #803: the page of a stay asks its own questions before the run. */
  onStartAssignment?: () => void;
  /** Set on the page of a stay, where the start question must say which hotel it is about. */
  hotelName?: string;
}

function CopyModals({ state, handlers }: Pick<PageModalsProps, 'state' | 'handlers'>) {
  const translate = useTranslations('trips.rooms.modals');
  const translateCopy = useTranslations('trips.rooms.copy');
  const translateCommon = useTranslations('common');
  const { showCopyModal, showCopyConfirmationModal, copying } = state;
  const { availableAccommodations, selectedSourceAccommodation } = state;
  return (
    <>
      <StandardModal
        isOpen={showCopyModal}
        title={translateCopy('title')}
        onClose={handlers.handleCancelCopy}
        showCloseButton={false}
        maxWidth="md"
      >
        <CopyAccommodationModalContent
          availableAccommodations={availableAccommodations}
          selectedSourceAccommodation={selectedSourceAccommodation}
          copying={copying}
          onSelect={handlers.setSelectedSourceAccommodation}
          onCancel={handlers.handleCancelCopy}
          onConfirm={handlers.handleConfirmCopy}
        />
      </StandardModal>
      <ConfirmationModal
        isOpen={showCopyConfirmationModal}
        onCancel={handlers.handleCancelCopy}
        onConfirm={handlers.handleCopyRoomData}
        title={translate('copyConfirmTitle')}
        message={translate('copyConfirmMessage')}
        confirmButtonText={translate('copyConfirm')}
        cancelButtonText={translateCommon('actions.cancel')}
        isLoading={copying}
      />
    </>
  );
}

export default function PageModals({
  state,
  handlers,
  onStartAssignment = handlers.handleStartRoomAssignment,
  hotelName,
}: PageModalsProps) {
  const translate = useTranslations('trips.rooms.modals');
  const translateRemoval = useTranslations('trips.rooms.removal');
  const translateCommon = useTranslations('common');
  const locale = useAppLocale();
  const isolate = useLeftToRight();
  const {
    showRoomRemovalModal,
    pendingRoomChanges,
    isConfirmingRemoval,
    showConfirmationModal,
    isAssigningRooms,
  } = state;

  return (
    <>
      <ConfirmationModal
        isOpen={showRoomRemovalModal}
        onCancel={handlers.handleCancelRoomRemoval}
        onConfirm={handlers.handleConfirmRoomRemoval}
        title={translate('removeTitle')}
        message={buildRoomRemovalMessage(pendingRoomChanges, translateRemoval, locale)}
        confirmButtonText={translateCommon('actions.delete')}
        cancelButtonText={translateCommon('actions.cancel')}
        isLoading={isConfirmingRemoval}
      />
      <ConfirmationModal
        isOpen={showConfirmationModal}
        onCancel={handlers.handleCancelRoomAssignment}
        onConfirm={onStartAssignment}
        title={
          hotelName
            ? translate('startTitleHotel', { hotel: isolate(hotelName) })
            : translate('startTitle')
        }
        message={translate('startMessage')}
        confirmButtonText={translate('startConfirm')}
        cancelButtonText={translate('startLater')}
        isLoading={isAssigningRooms}
      />
      <CopyModals state={state} handlers={handlers} />
    </>
  );
}
