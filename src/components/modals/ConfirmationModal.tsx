'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { TriangleAlert } from 'lucide-react';

import StandardModal from './StandardModal';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmButtonText?: string;
  cancelButtonText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
  requireTextInput?: boolean;
  confirmationText?: string;
  destructive?: boolean;
  errorMessage?: string | null;
}

function ConfirmationErrorNotice({ message }: { message: string }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-start">
      <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
      <p className="text-red-800">{message}</p>
    </div>
  );
}

interface ConfirmationTextInputProps {
  inputValue: string;
  onInputChange: (value: string) => void;
  confirmationText: string;
  showInputError: boolean;
}

function ConfirmationTextInput({
  inputValue,
  onInputChange,
  confirmationText,
  showInputError,
}: ConfirmationTextInputProps) {
  const translate = useTranslations('common.confirmation');
  const borderClass = showInputError
    ? 'border-red-500 bg-red-50'
    : 'border-gray-300 focus:border-yellow-500 focus:ring-1 focus:ring-yellow-500';

  return (
    <div className="mb-8">
      <input
        type="text"
        value={inputValue}
        onChange={(e) => onInputChange(e.target.value)}
        placeholder={translate('typePrompt', { text: confirmationText })}
        className={`text-lg-custom w-full rounded-lg border p-3 text-center ${borderClass}`}
      />
      {showInputError && (
        <p className="text-lg-custom mt-2 text-red-500">
          {translate('mismatch', { text: confirmationText })}
        </p>
      )}
    </div>
  );
}

interface ConfirmationActionsProps {
  onCancel: () => void;
  onConfirm: () => void;
  isLoading: boolean;
  isConfirmDisabled: boolean;
  cancelButtonText: string;
  confirmButtonText: string;
  destructive: boolean;
}

function ConfirmationActions({
  onCancel,
  onConfirm,
  isLoading,
  isConfirmDisabled,
  cancelButtonText,
  confirmButtonText,
  destructive,
}: ConfirmationActionsProps) {
  const translate = useTranslations('common.status');
  const confirmClass = destructive
    ? 'bg-red-600 text-white hover:bg-red-700'
    : 'bg-yellow-500 text-white hover:bg-yellow-600';

  return (
    <div className="flex justify-center gap-4">
      <button
        onClick={onCancel}
        disabled={isLoading}
        className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50 disabled:opacity-50"
      >
        {cancelButtonText}
      </button>
      <button
        onClick={onConfirm}
        disabled={isConfirmDisabled}
        className={`min-w-[140px] rounded-lg px-8 py-3 font-medium transition-colors disabled:opacity-50 ${confirmClass}`}
      >
        {isLoading ? translate('busy') : confirmButtonText}
      </button>
    </div>
  );
}

function isTextMatch(input: string, expected: string) {
  return input.toLowerCase() === expected.toLowerCase();
}

interface ConfirmationModalBodyProps extends ConfirmationActionsProps, ConfirmationTextInputProps {
  message: string;
  requireTextInput: boolean;
  errorMessage: string | null;
}

function ConfirmationModalBody(props: ConfirmationModalBodyProps) {
  const { message, requireTextInput, inputValue, onInputChange, confirmationText, showInputError } =
    props;
  const { onCancel, onConfirm, isLoading, isConfirmDisabled, cancelButtonText, confirmButtonText } =
    props;
  const { destructive, errorMessage } = props;

  return (
    <div className="text-center">
      <p className="text-lg-custom mb-8 text-gray-800" data-ph-mask>
        {message}
      </p>
      {errorMessage && <ConfirmationErrorNotice message={errorMessage} />}
      {requireTextInput && (
        <ConfirmationTextInput
          inputValue={inputValue}
          onInputChange={onInputChange}
          confirmationText={confirmationText}
          showInputError={showInputError}
        />
      )}
      <ConfirmationActions
        onCancel={onCancel}
        onConfirm={onConfirm}
        isLoading={isLoading}
        isConfirmDisabled={isConfirmDisabled}
        cancelButtonText={cancelButtonText}
        confirmButtonText={confirmButtonText}
        destructive={destructive}
      />
    </div>
  );
}

interface ConfirmationStateHandlers {
  onConfirm: () => void;
  onCancel: () => void;
  onInputChange: (v: string) => void;
  inputValue: string;
  showInputError: boolean;
  isConfirmDisabled: boolean;
}

function buildBodyProps(
  modal: Required<ConfirmationModalProps>,
  state: ConfirmationStateHandlers,
): ConfirmationModalBodyProps {
  return {
    message: modal.message,
    requireTextInput: modal.requireTextInput,
    errorMessage: modal.errorMessage,
    confirmationText: modal.confirmationText,
    cancelButtonText: modal.cancelButtonText,
    confirmButtonText: modal.confirmButtonText,
    isLoading: modal.isLoading,
    destructive: modal.destructive,
    inputValue: state.inputValue,
    showInputError: state.showInputError,
    isConfirmDisabled: state.isConfirmDisabled,
    onConfirm: state.onConfirm,
    onCancel: state.onCancel,
    onInputChange: state.onInputChange,
  };
}

function useConfirmationModalState(params: {
  requireTextInput: boolean;
  confirmationText: string;
  isLoading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [inputValue, setInputValue] = useState('');
  const [showInputError, setShowInputError] = useState(false);

  const handleConfirm = () => {
    if (params.requireTextInput && !isTextMatch(inputValue, params.confirmationText)) {
      setShowInputError(true);
      return;
    }
    setShowInputError(false);
    params.onConfirm();
    setInputValue('');
  };

  const handleCancel = () => {
    setInputValue('');
    setShowInputError(false);
    params.onCancel();
  };

  const handleInputChange = (value: string) => {
    setInputValue(value);
    setShowInputError(false);
  };

  const isConfirmDisabled =
    params.isLoading ||
    (params.requireTextInput && !isTextMatch(inputValue, params.confirmationText));

  return {
    inputValue,
    showInputError,
    isConfirmDisabled,
    handleConfirm,
    handleCancel,
    handleInputChange,
  };
}

function buildStateHandlers(
  state: ReturnType<typeof useConfirmationModalState>,
): ConfirmationStateHandlers {
  return {
    inputValue: state.inputValue,
    showInputError: state.showInputError,
    isConfirmDisabled: state.isConfirmDisabled,
    onConfirm: state.handleConfirm,
    onCancel: state.handleCancel,
    onInputChange: state.handleInputChange,
  };
}

function buildModalProps(
  props: Required<ConfirmationModalProps>,
  stateHandlers: ConfirmationStateHandlers,
) {
  return buildBodyProps(props, stateHandlers);
}

export default function ConfirmationModal({
  isOpen,
  title,
  message,
  confirmButtonText,
  cancelButtonText,
  onConfirm,
  onCancel,
  isLoading = false,
  requireTextInput = false,
  confirmationText = '',
  destructive = false,
  errorMessage = null,
}: ConfirmationModalProps) {
  const translate = useTranslations('common.actions');
  const state = useConfirmationModalState({
    requireTextInput,
    confirmationText,
    isLoading,
    onConfirm,
    onCancel,
  });

  const modal = {
    isOpen,
    title,
    message,
    confirmButtonText: confirmButtonText ?? translate('confirm'),
    cancelButtonText: cancelButtonText ?? translate('cancel'),
    onConfirm,
    onCancel,
    isLoading,
    requireTextInput,
    confirmationText,
    destructive,
    errorMessage,
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title={title}
      onClose={state.handleCancel}
      showCloseButton={false}
    >
      <ConfirmationModalBody {...buildModalProps(modal, buildStateHandlers(state))} />
    </StandardModal>
  );
}
