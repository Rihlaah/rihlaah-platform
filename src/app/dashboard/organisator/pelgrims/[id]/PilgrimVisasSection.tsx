'use client';

import { useState } from 'react';

import { formatDateNl, isVisaExpired } from '@/lib/visa/visa-dates';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { useDeletePilgrimVisa, usePilgrimVisas } from '@/hooks/queries/usePilgrimVisas';

import PilgrimVisaFormModal from './PilgrimVisaFormModal';
import PilgrimVisaTripStatusBlock from './PilgrimVisaTripStatusBlock';

import type { PilgrimVisa } from '@/lib/types/visa-board';

interface PilgrimVisasSectionProps {
  pilgrimId: string;
  /** Id of a freshly uploaded visa document; shows the "record a visa" prompt. */
  uploadedVisaDocumentId: string | null;
  onDismissUploadPrompt: () => void;
}

interface FormModalState {
  visa: PilgrimVisa | null;
  documentId: string | null;
}

function VisaStatusChip({ expiryDate }: { expiryDate: string }) {
  const expired = isVisaExpired(expiryDate);
  const colorClasses = expired ? 'bg-gray-100 text-gray-800' : 'bg-green-100 text-green-800';

  return (
    <span
      className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${colorClasses}`}
    >
      {expired ? 'verlopen' : 'geldig'}
    </span>
  );
}

interface VisaRowProps {
  visa: PilgrimVisa;
  onEdit: (visa: PilgrimVisa) => void;
  onDelete: (visa: PilgrimVisa) => void;
}

function VisaRow({ visa, onEdit, onDelete }: VisaRowProps) {
  return (
    <tr>
      <td className="px-4 py-3 whitespace-nowrap">{formatDateNl(visa.expiry_date)}</td>
      <td className="px-4 py-3 whitespace-nowrap">{visa.visa_number || '–'}</td>
      <td className="px-4 py-3 whitespace-nowrap">
        {visa.document_id ? (
          <SecureDocumentViewButton
            source="pilgrim_documents"
            documentId={visa.document_id}
            className="text-yellow-500 underline hover:text-yellow-600"
          >
            Document bekijken
          </SecureDocumentViewButton>
        ) : (
          <span className="text-gray-500">Geen document</span>
        )}
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <VisaStatusChip expiryDate={visa.expiry_date} />
      </td>
      <td className="space-x-4 px-4 py-3 text-right whitespace-nowrap">
        <button type="button" onClick={() => onEdit(visa)} className="text-yellow-500">
          Bewerken
        </button>
        <button type="button" onClick={() => onDelete(visa)} className="text-red-600">
          Verwijderen
        </button>
      </td>
    </tr>
  );
}

function VisasTable(props: { visas: PilgrimVisa[] } & Omit<VisaRowProps, 'visa'>) {
  const { visas, onEdit, onDelete } = props;
  if (visas.length === 0) {
    return <p className="text-sm text-gray-500">Nog geen visums vastgelegd</p>;
  }

  return (
    <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
      <thead className="text-xs text-gray-500 uppercase">
        <tr>
          <th className="px-4 py-2">Vervaldatum</th>
          <th className="px-4 py-2">Visumnummer</th>
          <th className="px-4 py-2">Document</th>
          <th className="px-4 py-2">Status</th>
          <th className="px-4 py-2" />
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
        {visas.map((visa) => (
          <VisaRow key={visa.id} visa={visa} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </tbody>
    </table>
  );
}

interface UploadPromptProps {
  onRecord: () => void;
  onDismiss: () => void;
}

function UploadPrompt({ onRecord, onDismiss }: UploadPromptProps) {
  return (
    <div className="mb-4 flex items-center justify-between rounded-lg bg-blue-50 p-4 text-blue-800">
      <p>Visumdocument geüpload. Wil je meteen een visum vastleggen?</p>
      <div className="flex items-center space-x-3">
        <button
          type="button"
          onClick={onRecord}
          className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          Visum vastleggen
        </button>
        <button type="button" onClick={onDismiss} className="text-blue-800 underline">
          Sluiten
        </button>
      </div>
    </div>
  );
}

function useVisaDeletion() {
  const deleteVisa = useDeletePilgrimVisa();
  const [visaToDelete, setVisaToDelete] = useState<PilgrimVisa | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cancel = () => {
    setVisaToDelete(null);
    setErrorMessage(null);
  };
  const confirm = async () => {
    if (!visaToDelete) {
      return;
    }
    try {
      await deleteVisa.mutateAsync(visaToDelete.id);
      cancel();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'Verwijderen is mislukt.');
    }
  };

  return {
    visaToDelete,
    errorMessage,
    isDeleting: deleteVisa.isPending,
    request: setVisaToDelete,
    cancel,
    confirm,
  };
}

function SectionHeader({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <h2 className="text-xl font-semibold text-gray-900">Visums</h2>
      <button
        type="button"
        onClick={onAdd}
        className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-gray-900 hover:bg-yellow-500"
      >
        Visum toevoegen
      </button>
    </div>
  );
}

function VisaDeleteModal({ deletion }: { deletion: ReturnType<typeof useVisaDeletion> }) {
  return (
    <ConfirmationModal
      isOpen={deletion.visaToDelete !== null}
      title="Visum verwijderen"
      message="Weet je zeker dat je dit visum wilt verwijderen?"
      confirmButtonText="Verwijderen"
      cancelButtonText="Annuleren"
      destructive
      isLoading={deletion.isDeleting}
      errorMessage={deletion.errorMessage}
      onConfirm={() => void deletion.confirm()}
      onCancel={deletion.cancel}
    />
  );
}

export default function PilgrimVisasSection({
  pilgrimId,
  uploadedVisaDocumentId,
  onDismissUploadPrompt,
}: PilgrimVisasSectionProps) {
  const { data } = usePilgrimVisas(pilgrimId);
  const deletion = useVisaDeletion();
  const [formModal, setFormModal] = useState<FormModalState | null>(null);

  const openRecordFromUpload = () => {
    setFormModal({ visa: null, documentId: uploadedVisaDocumentId });
    onDismissUploadPrompt();
  };

  return (
    <div className="rounded-lg bg-white p-6 shadow" data-ph-mask>
      <SectionHeader onAdd={() => setFormModal({ visa: null, documentId: null })} />
      {uploadedVisaDocumentId && (
        <UploadPrompt onRecord={openRecordFromUpload} onDismiss={onDismissUploadPrompt} />
      )}
      <VisasTable
        visas={data ?? []}
        onEdit={(visa) => setFormModal({ visa, documentId: null })}
        onDelete={deletion.request}
      />
      <PilgrimVisaTripStatusBlock pilgrimId={pilgrimId} />
      {formModal && (
        <PilgrimVisaFormModal
          pilgrimId={pilgrimId}
          visa={formModal.visa}
          preselectedDocumentId={formModal.documentId}
          onClose={() => setFormModal(null)}
        />
      )}
      <VisaDeleteModal deletion={deletion} />
    </div>
  );
}
