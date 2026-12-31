'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { packageFormValues } from '@/lib/services/hajj-packages/hajj-package-form-values';
import PackageOverviewEditor from '@/components/hajj/package-overview-editor/PackageOverviewEditor';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { NEW_PACKAGE, useHajjPackageActions } from '@/hooks/useHajjPackageActions';

import HajjPackageForm from './HajjPackageForm';
import HajjPackageRow from './HajjPackageRow';

import type { HajjPackageActions } from '@/hooks/useHajjPackageActions';
import type { HajjPackage, HajjPackageList } from '@/lib/services/hajj-packages/hajj-package-types';

// Card #765: the list of packages with the one form, for a new package and for editing one.

interface PanelProps {
  seasonId: string;
  list: HajjPackageList;
}

function AddButton({ onClick }: { onClick: () => void }) {
  const translate = useTranslations('hajjSeasons.packages');
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
    >
      {translate('add')}
    </button>
  );
}

interface EditorProps {
  actions: HajjPackageActions;
  list: HajjPackageList;
  edited: HajjPackage | undefined;
}

function PackageEditor({ actions, list, edited }: EditorProps) {
  const translate = useTranslations('hajjSeasons.packages.form');
  return (
    <HajjPackageForm
      key={actions.editing}
      title={edited ? translate('titleEdit') : translate('titleNew')}
      initialValues={packageFormValues(edited)}
      trips={list.trips}
      isSaving={actions.isSaving}
      serverErrors={actions.fieldErrors}
      formError={actions.formError}
      onSubmit={actions.save}
      onCancel={actions.close}
    />
  );
}

interface ItemProps {
  seasonId: string;
  actions: HajjPackageActions;
  list: HajjPackageList;
}

// A row, its form, or its hotels and flights.
function PackageItem({ item, ...props }: ItemProps & { item: HajjPackage }) {
  const { seasonId, actions, list } = props;
  const [isOverviewOpen, setOverviewOpen] = useState(false);
  if (actions.editing === item.id) {
    return <PackageEditor actions={actions} list={list} edited={item} />;
  }
  if (isOverviewOpen) {
    const close = () => setOverviewOpen(false);
    return <PackageOverviewEditor seasonId={seasonId} item={item} onClose={close} />;
  }
  return <HajjPackageRow item={item} actions={actions} onOverview={() => setOverviewOpen(true)} />;
}

function PackageItems(props: ItemProps) {
  return (
    <ul className="flex flex-col gap-4">
      {props.list.packages.map((item) => (
        <li key={item.id}>
          <PackageItem {...props} item={item} />
        </li>
      ))}
    </ul>
  );
}

function DeleteQuestion({ actions }: { actions: HajjPackageActions }) {
  const translate = useTranslations('hajjSeasons.packages.delete');
  return (
    <ConfirmationModal
      isOpen={actions.pendingDelete !== null}
      title={translate('title')}
      message={translate('message', { name: actions.pendingDelete?.name ?? '' })}
      confirmButtonText={translate('confirm')}
      isLoading={actions.isDeleting}
      errorMessage={actions.deleteError}
      onConfirm={actions.confirmDelete}
      onCancel={actions.cancelDelete}
      destructive
    />
  );
}

export default function HajjPackagePanel({ seasonId, list }: PanelProps) {
  const translate = useTranslations('hajjSeasons.packages');
  const actions = useHajjPackageActions(seasonId);
  const isEmpty = list.packages.length === 0;
  const canAdd = actions.editing !== NEW_PACKAGE;
  return (
    <div className="flex flex-col gap-4">
      {canAdd && !isEmpty && (
        <div className="self-end">
          <AddButton onClick={() => actions.open(NEW_PACKAGE)} />
        </div>
      )}
      {actions.actionError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">
          {actions.actionError}
        </p>
      )}
      {!canAdd && <PackageEditor actions={actions} list={list} edited={undefined} />}
      {canAdd && isEmpty && (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-gray-500">{translate('empty')}</p>
          <AddButton onClick={() => actions.open(NEW_PACKAGE)} />
        </div>
      )}
      <PackageItems seasonId={seasonId} actions={actions} list={list} />
      <DeleteQuestion actions={actions} />
    </div>
  );
}
