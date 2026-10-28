'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { guideService } from '@/lib/database';
import { hasRole } from '@/lib/helpers/role-utils';
import { reportRepositoryError } from '@/lib/observability/report-error';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';
import EditButton from '@/components/ui/EditButton';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useAssignPilgrimToGroup,
  useDeleteGroup,
  useGroupsByTrip,
  useMovePilgrimToGroup,
  useRemovePilgrimFromGroup,
  useUpdateGroup,
} from '@/hooks/queries/useGroups';
import { useTrip, useTripDetails } from '@/hooks/queries/useTrips';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { Group, Guide, Pilgrim, Trip } from '@/lib/types';

// ---------------------------------------------------------------------------
// Early-return page states
// ---------------------------------------------------------------------------

function GroupDetailPageLoading() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <PageContainer>
        <div className="animate-pulse">
          <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
          <div className="rounded-lg bg-white p-6 shadow">
            <div className="mb-4 h-4 w-1/2 rounded bg-gray-200"></div>
            <div className="h-4 w-1/3 rounded bg-gray-200"></div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function GroupDetailPageError({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <PageContainer>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-600">{message}</p>
        </div>
      </PageContainer>
    </div>
  );
}

function GroupDetailPageNotFound() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <PageContainer>
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
          <p className="text-yellow-600">Groep niet gevonden</p>
        </div>
      </PageContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group info card — edit / read-only field helpers
// ---------------------------------------------------------------------------

interface GroupNameFieldProps {
  isEditing: boolean;
  groupName: string;
  editGroupName: string;
  onEditGroupNameChange: (value: string) => void;
}

function GroupNameField({
  isEditing,
  groupName,
  editGroupName,
  onEditGroupNameChange,
}: GroupNameFieldProps) {
  if (isEditing) {
    return (
      <>
        <label className="mb-1 block text-sm font-medium text-gray-700">Groepsnaam</label>
        <input
          type="text"
          value={editGroupName}
          onChange={(e) => onEditGroupNameChange(e.target.value)}
          className="w-full rounded-none border-t-0 border-r-0 border-b-2 border-l-0 border-yellow-400 bg-transparent px-3 py-2 focus:border-yellow-500 focus:ring-0"
        />
      </>
    );
  }
  return <DataField label="Groepsnaam" value={groupName} />;
}

interface GuideFieldProps {
  isEditing: boolean;
  guide: Group['guide'];
  editGuideId: string | null;
  availableGuides: Guide[];
  onEditGuideIdChange: (value: string | null) => void;
}

function GuideField({
  isEditing,
  guide,
  editGuideId,
  availableGuides,
  onEditGuideIdChange,
}: GuideFieldProps) {
  if (isEditing) {
    return (
      <>
        <label className="mb-1 block text-sm font-medium text-gray-700">Begeleider</label>
        <select
          value={editGuideId || ''}
          onChange={(e) => onEditGuideIdChange(e.target.value || null)}
          className="w-full rounded-none border-t-0 border-r-0 border-b-2 border-l-0 border-yellow-400 bg-transparent px-3 py-2 focus:border-yellow-500 focus:ring-0"
        >
          <option value="">Geen begeleider</option>
          {availableGuides.map((guide) => (
            <option key={guide.id} value={guide.id}>
              {guide.first_name} {guide.last_name}
            </option>
          ))}
        </select>
      </>
    );
  }
  const guideLabel = guide
    ? `${guide.first_name} ${guide.last_name}`
    : 'Geen begeleider toegewezen';
  return <DataField label="Begeleider" value={guideLabel} />;
}

// ---------------------------------------------------------------------------
// Edit action buttons bar
// ---------------------------------------------------------------------------

interface GroupEditActionsProps {
  saving: boolean;
  deletingGroup: boolean;
  onDelete: () => void;
  onCancel: () => void;
  onSave: () => void;
}

function GroupEditActions({
  saving,
  deletingGroup,
  onDelete,
  onCancel,
  onSave,
}: GroupEditActionsProps) {
  return (
    <div className="mt-6 flex items-center justify-between border-t border-gray-200 pt-6">
      <button
        onClick={onDelete}
        disabled={saving || deletingGroup}
        className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
      >
        {deletingGroup ? 'Verwijderen...' : 'Verwijder groep'}
      </button>
      <div className="flex gap-3">
        <button
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg border border-yellow-400 px-4 py-2 text-yellow-400 transition-colors hover:bg-yellow-50 disabled:opacity-50"
        >
          Annuleren
        </button>
        <button
          onClick={onSave}
          disabled={saving}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {saving ? 'Opslaan...' : 'Opslaan'}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pilgrim table — header with search + add button
// ---------------------------------------------------------------------------

interface PilgrimsTableHeaderProps {
  pilgrimCount: number;
  searchTerm: string;
  isArchived: boolean;
  onSearchChange: (value: string) => void;
  onAddPilgrimClick: () => void;
}

function PilgrimsTableHeader({
  pilgrimCount,
  searchTerm,
  isArchived,
  onSearchChange,
  onAddPilgrimClick,
}: PilgrimsTableHeaderProps) {
  const pilgrimCountLabel = pilgrimCount > 0 ? `(${pilgrimCount})` : '';
  return (
    <div className="border-b border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <SectionTitle title={`Pelgrims ${pilgrimCountLabel}`} className="mb-0" />
        <div className="flex items-center gap-3">
          <div className="relative">
            <input
              type="text"
              placeholder="Zoeken"
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="rounded-lg border border-gray-300 py-2 pr-10 pl-4 focus:border-transparent focus:ring-2 focus:ring-yellow-500"
            />
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3">
              <svg
                className="h-5 w-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>
          {!isArchived && (
            <button
              onClick={onAddPilgrimClick}
              className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
            >
              Toevoegen
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pilgrim table — column definitions factory
// ---------------------------------------------------------------------------

interface PilgrimColumnsConfig {
  isEditing: boolean;
  group: Group;
  availableGroups: Group[];
  trip: Trip | null;
  movingPilgrim: string | null;
  removingPilgrim: string | null;
  onMovePilgrim: (pilgrimId: string, targetGroupId: string) => void;
  onRemovePilgrimClick: (pilgrimId: string, pilgrimName: string) => void;
}

function buildPilgrimColumns({
  isEditing,
  group,
  availableGroups,
  trip,
  movingPilgrim,
  removingPilgrim,
  onMovePilgrim,
  onRemovePilgrimClick,
}: PilgrimColumnsConfig): Column<Pilgrim>[] {
  return [
    { header: 'Voornaam', accessor: 'first_name', sortable: true, field: 'first_name' },
    { header: 'Achternaam', accessor: 'last_name', sortable: true, field: 'last_name' },
    {
      header: 'Groep',
      render: (pilgrim) =>
        isEditing ? (
          <select
            value={group.id}
            onChange={(e) => onMovePilgrim(pilgrim.id, e.target.value)}
            disabled={movingPilgrim === pilgrim.id}
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-none border-t-0 border-r-0 border-b-2 border-l-0 border-yellow-400 bg-transparent px-2 py-1 text-base focus:border-yellow-500 focus:ring-0 disabled:opacity-50"
          >
            {availableGroups.map((grp) => (
              <option key={grp.id} value={grp.id}>
                {grp.group_name} ({grp.pilgrims?.length || 0}/{trip?.max_group_size || 15})
              </option>
            ))}
          </select>
        ) : (
          <span className="text-gray-800">{group.group_name}</span>
        ),
    },
    {
      header: '',
      render: (pilgrim) =>
        isEditing ? (
          <div className="flex items-center justify-end gap-8">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRemovePilgrimClick(pilgrim.id, `${pilgrim.first_name} ${pilgrim.last_name}`);
              }}
              disabled={removingPilgrim === pilgrim.id}
              className="rounded border border-red-500 px-3 py-1 text-base text-red-500 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              {removingPilgrim === pilgrim.id ? 'Verwijderen...' : 'Verwijder'}
            </button>
          </div>
        ) : null,
    },
  ];
}

// ---------------------------------------------------------------------------
// Pilgrim table — body (empty state or table)
// ---------------------------------------------------------------------------

interface PilgrimsTableBodyProps {
  filteredPilgrims: Pilgrim[];
  sortedPilgrims: Pilgrim[];
  searchTerm: string;
  isEditing: boolean;
  sortField: 'first_name' | 'last_name';
  sortDirection: 'asc' | 'desc';
  columns: Column<Pilgrim>[];
  onRowClick: (pilgrim: Pilgrim) => void;
  onSort: (field: string) => void;
}

function PilgrimsTableBody({
  filteredPilgrims,
  sortedPilgrims,
  searchTerm,
  isEditing,
  sortField,
  sortDirection,
  columns,
  onRowClick,
  onSort,
}: PilgrimsTableBodyProps) {
  if (filteredPilgrims.length === 0) {
    const emptyMessage = searchTerm.trim()
      ? `Geen pelgrims gevonden die beginnen met "${searchTerm}"`
      : 'Geen pelgrims in deze groep';
    return (
      <div className="py-8 text-center">
        <p className="text-gray-500">{emptyMessage}</p>
      </div>
    );
  }
  return (
    <DashboardTable
      columns={columns}
      data={sortedPilgrims}
      onRowClick={onRowClick}
      onSort={onSort}
      sortField={sortField}
      sortDirection={sortDirection}
      showActionColumn={!isEditing}
    />
  );
}

// ---------------------------------------------------------------------------
// Add pilgrim modal content
// ---------------------------------------------------------------------------

interface AddPilgrimModalProps {
  isOpen: boolean;
  availablePilgrims: Pilgrim[];
  addingPilgrim: string | null;
  onAddPilgrim: (pilgrimId: string) => void;
  onClose: () => void;
}

function AddPilgrimModal({
  isOpen,
  availablePilgrims,
  addingPilgrim,
  onAddPilgrim,
  onClose,
}: AddPilgrimModalProps) {
  return (
    <StandardModal
      isOpen={isOpen}
      title="Pelgrim toevoegen aan groep"
      onClose={onClose}
      showCloseButton={false}
    >
      {availablePilgrims.length === 0 ? (
        <p className="text-center text-lg text-gray-800">
          Alle pelgrims zijn al toegewezen aan een groep.
        </p>
      ) : (
        <div className="max-h-[400px] space-y-4 overflow-y-auto">
          {availablePilgrims.map((pilgrim) => (
            <div
              key={pilgrim.id}
              className="flex items-center justify-between rounded-lg border border-gray-200 p-4"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-400">
                  <span className="text-sm font-semibold text-gray-800">
                    {pilgrim.first_name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-gray-800">
                    {pilgrim.first_name} {pilgrim.last_name}
                  </p>
                  <p className="text-sm text-gray-500">{pilgrim.email}</p>
                </div>
              </div>
              <button
                onClick={() => onAddPilgrim(pilgrim.id)}
                disabled={addingPilgrim === pilgrim.id}
                className="rounded-lg bg-yellow-500 px-4 py-2 text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {addingPilgrim === pilgrim.id ? 'Toevoegen...' : 'Toevoegen'}
              </button>
            </div>
          ))}
        </div>
      )}
    </StandardModal>
  );
}

// ---------------------------------------------------------------------------
// Group page header (title + optional edit button)
// ---------------------------------------------------------------------------

interface GroupPageHeaderProps {
  isEditing: boolean;
  isArchived: boolean;
  groupName: string;
  onEditClick: () => void;
}

function GroupPageHeader({ isEditing, isArchived, groupName, onEditClick }: GroupPageHeaderProps) {
  const title = isEditing ? 'Groep bewerken' : groupName;
  return (
    <div className="mb-8 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <PageTitle title={title} className="mb-0" />
        {!isEditing && !isArchived && <EditButton onClick={onEditClick} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group info card (name + guide fields + optional edit action buttons)
// ---------------------------------------------------------------------------

interface GroupInfoCardProps {
  isEditing: boolean;
  group: Group;
  editGroupName: string;
  editGuideId: string | null;
  availableGuides: Guide[];
  saving: boolean;
  deletingGroup: boolean;
  onEditGroupNameChange: (value: string) => void;
  onEditGuideIdChange: (value: string | null) => void;
  onDelete: () => void;
  onCancel: () => void;
  onSave: () => void;
}

function GroupInfoCard({
  isEditing,
  group,
  editGroupName,
  editGuideId,
  availableGuides,
  saving,
  deletingGroup,
  onEditGroupNameChange,
  onEditGuideIdChange,
  onDelete,
  onCancel,
  onSave,
}: GroupInfoCardProps) {
  return (
    <div className="mb-6 rounded-lg bg-white p-6 shadow">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <GroupNameField
            isEditing={isEditing}
            groupName={group.group_name}
            editGroupName={editGroupName}
            onEditGroupNameChange={onEditGroupNameChange}
          />
        </div>
        <div>
          <GuideField
            isEditing={isEditing}
            guide={group.guide}
            editGuideId={editGuideId}
            availableGuides={availableGuides}
            onEditGuideIdChange={onEditGuideIdChange}
          />
        </div>
      </div>
      {isEditing && (
        <GroupEditActions
          saving={saving}
          deletingGroup={deletingGroup}
          onDelete={onDelete}
          onCancel={onCancel}
          onSave={onSave}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Pure filtering and sorting helpers
// ---------------------------------------------------------------------------

function filterPilgrimsBySearchTerm(pilgrims: Pilgrim[], searchTerm: string): Pilgrim[] {
  if (!searchTerm.trim()) {
    return pilgrims;
  }
  const search = searchTerm.toLowerCase().trim();
  return pilgrims.filter((pilgrim) => {
    const first_name = (pilgrim.first_name || '').toLowerCase().trim();
    const last_name = (pilgrim.last_name || '').toLowerCase().trim();
    return first_name.startsWith(search) || last_name.startsWith(search);
  });
}

function sortPilgrims(
  pilgrims: Pilgrim[],
  sortField: 'first_name' | 'last_name',
  sortDirection: 'asc' | 'desc',
): Pilgrim[] {
  return [...pilgrims].sort((pilgrimA, pilgrimB) => {
    const valueA = (
      sortField === 'first_name' ? pilgrimA.first_name : pilgrimA.last_name
    ).toLowerCase();
    const valueB = (
      sortField === 'first_name' ? pilgrimB.first_name : pilgrimB.last_name
    ).toLowerCase();
    return sortDirection === 'asc' ? valueA.localeCompare(valueB) : valueB.localeCompare(valueA);
  });
}

function toggleSortDirection(
  currentField: 'first_name' | 'last_name',
  newField: 'first_name' | 'last_name',
  currentDirection: 'asc' | 'desc',
): { field: 'first_name' | 'last_name'; direction: 'asc' | 'desc' } {
  if (currentField === newField) {
    return { field: currentField, direction: currentDirection === 'asc' ? 'desc' : 'asc' };
  }
  return { field: newField, direction: 'asc' };
}

function isTripArchived(trip: Trip | null): boolean {
  return trip?.status === 'archived';
}

function resolveGroupCapacityError(pilgrimCount: number, trip: Trip | null): string | null {
  const maxGroupSize = trip?.max_group_size || 15;
  if (pilgrimCount >= maxGroupSize) {
    return `Deze groep is vol (${pilgrimCount}/${maxGroupSize}). Verwijder eerst een pelgrim uit deze groep.`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// GroupDetailPage — main page component
// ---------------------------------------------------------------------------

function renderPageState(
  loading: boolean,
  error: string | null,
  group: Group | null,
): React.ReactNode | null {
  if (loading) {
    return <GroupDetailPageLoading />;
  }
  if (error) {
    return <GroupDetailPageError message={error} />;
  }
  if (!group) {
    return <GroupDetailPageNotFound />;
  }
  return null;
}

export default function GroupDetailPage() {
  const params = useParams();
  const router = useRouter();

  const tripId = params.id as string;
  const groupId = params.groupId as string;

  const { data: user, isPending: userPending } = useCurrentUser();

  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState<'first_name' | 'last_name'>('first_name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const [isEditing, setIsEditing] = useState(false);
  const [editGroupName, setEditGroupName] = useState('');
  const [editGuideId, setEditGuideId] = useState<string | null>(null);
  const [availableGuides, setAvailableGuides] = useState<Guide[]>([]);

  const [removingPilgrim, setRemovingPilgrim] = useState<string | null>(null);
  const [movingPilgrim, setMovingPilgrim] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [showAddPilgrimModal, setShowAddPilgrimModal] = useState(false);
  const [addingPilgrim, setAddingPilgrim] = useState<string | null>(null);
  const [showRemoveConfirmModal, setShowRemoveConfirmModal] = useState(false);
  const [pilgrimToRemove, setPilgrimToRemove] = useState<{ id: string; name: string } | null>(null);
  const [showDeleteGroupModal, setShowDeleteGroupModal] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);

  // ---------------------------------------------------------------------------
  // Data (queries enabled once the user is authenticated)
  // ---------------------------------------------------------------------------

  // getByTripId and getById share GROUP_PILGRIM_DETAIL_QUERY, so the trip's
  // groups carry full pilgrim/guide data. One query backs both the current group
  // and the available-groups dropdown; every pilgrim assign/remove/move
  // invalidates groups.byTrip, so the group and its pilgrims stay fresh (the
  // groups.detail key that useGroup would use is *not* invalidated by those).
  const authedTripId = user ? tripId : '';
  const groupsQuery = useGroupsByTrip(authedTripId);
  const tripQuery = useTrip(authedTripId);
  const tripDetailsQuery = useTripDetails(authedTripId);

  const availableGroups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
  const group = useMemo(
    () => availableGroups.find((candidate) => candidate.id === groupId) ?? null,
    [availableGroups, groupId],
  );
  const pilgrims = useMemo(() => group?.pilgrims ?? [], [group]);
  const trip = tripQuery.data ?? null;

  const loading = userPending || groupsQuery.isPending;
  const pageError = useMemo(() => {
    if (error) {
      return error;
    }
    if (groupsQuery.error) {
      return 'Er is een fout opgetreden bij het laden van de groep';
    }
    return null;
  }, [error, groupsQuery.error]);

  // Pelgrims not yet assigned to any group in this trip. Derived from the trip
  // detail (all pilgrims) minus the trip's group members; both queries invalidate
  // on assign/remove/move, so this list refreshes without a manual reload.
  const availablePilgrims = useMemo(() => {
    const assignedPilgrimIds = new Set<string>();
    availableGroups.forEach((grp) => {
      grp.pilgrims?.forEach((pilgrim: Pilgrim) => assignedPilgrimIds.add(pilgrim.id));
    });
    return (tripDetailsQuery.data?.pilgrims ?? []).filter(
      (pilgrim: Pilgrim) => !assignedPilgrimIds.has(pilgrim.id),
    );
  }, [availableGroups, tripDetailsQuery.data]);

  const updateGroup = useUpdateGroup(tripId);
  const deleteGroup = useDeleteGroup(tripId);
  const assignPilgrim = useAssignPilgrimToGroup(tripId);
  const removePilgrim = useRemovePilgrimFromGroup(tripId);
  const movePilgrim = useMovePilgrimToGroup(tripId);

  // ---------------------------------------------------------------------------
  // Auth
  // ---------------------------------------------------------------------------

  useDashboardGuard(hasRole(user?.role, 'organizer'));

  // Guide dropdown options: no matching query hook (useGuides returns an
  // enriched, differently-shaped projection), so keep the plain read.
  const organizationId = user?.organization_id;
  useEffect(() => {
    if (!organizationId) {
      return;
    }
    let active = true;
    guideService
      .getByOrganizationId(organizationId)
      .then((guides) => {
        if (active) {
          setAvailableGuides(guides);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [organizationId]);

  // Seed the editable fields from the loaded group while not editing, so opening
  // the editor shows current values (mirrors the old loadGroup seeding).
  useEffect(() => {
    if (group && !isEditing) {
      setEditGroupName(group.group_name);
      setEditGuideId(group.guide_id || null);
    }
  }, [group, isEditing]);

  // ---------------------------------------------------------------------------
  // Filtering and sorting
  // ---------------------------------------------------------------------------

  const filteredPilgrims = filterPilgrimsBySearchTerm(pilgrims, searchTerm);
  const sortedPilgrims = sortPilgrims(filteredPilgrims, sortField, sortDirection);

  const handleSort = useCallback(
    (field: 'first_name' | 'last_name') => {
      const next = toggleSortDirection(sortField, field, sortDirection);
      setSortField(next.field);
      setSortDirection(next.direction);
    },
    [sortField, sortDirection],
  );

  // ---------------------------------------------------------------------------
  // Edit handlers
  // ---------------------------------------------------------------------------

  const handleEditClick = useCallback(() => {
    if (isTripArchived(trip)) {
      setError('Groepen van gearchiveerde reizen kunnen niet worden bewerkt');
      return;
    }
    setIsEditing(true);
  }, [trip]);

  const handleSaveChanges = useCallback(async () => {
    if (!group) {
      return;
    }
    if (isTripArchived(trip)) {
      setError('Groepen van gearchiveerde reizen kunnen niet worden bewerkt');
      setIsEditing(false);
      return;
    }
    try {
      setSaving(true);
      await updateGroup.mutateAsync([
        groupId,
        { group_name: editGroupName, guide_id: editGuideId },
      ]);
      setIsEditing(false);
    } catch (err) {
      reportRepositoryError('groepen.handleSaveChanges', err);
      setError('Er is een fout opgetreden bij het opslaan van de wijzigingen');
    } finally {
      setSaving(false);
    }
  }, [group, trip, groupId, editGroupName, editGuideId, updateGroup]);

  const handleCancelEdit = useCallback(() => {
    setIsEditing(false);
    setEditGroupName(group?.group_name || '');
    setEditGuideId(group?.guide_id || null);
  }, [group]);

  // ---------------------------------------------------------------------------
  // Pilgrim management handlers
  // ---------------------------------------------------------------------------

  const handleRemovePilgrimClick = useCallback((pilgrimId: string, pilgrimName: string) => {
    setPilgrimToRemove({ id: pilgrimId, name: pilgrimName });
    setShowRemoveConfirmModal(true);
  }, []);

  const handleConfirmRemovePilgrim = useCallback(async () => {
    if (!pilgrimToRemove) {
      return;
    }
    try {
      setRemovingPilgrim(pilgrimToRemove.id);
      await removePilgrim.mutateAsync([groupId, pilgrimToRemove.id]);
      setShowRemoveConfirmModal(false);
      setPilgrimToRemove(null);
    } catch (err) {
      reportRepositoryError('groepen.handleConfirmRemovePilgrim', err);
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim');
    } finally {
      setRemovingPilgrim(null);
    }
  }, [pilgrimToRemove, groupId, removePilgrim]);

  const handleMovePilgrim = useCallback(
    async (pilgrimId: string, targetGroupId: string) => {
      try {
        setMovingPilgrim(pilgrimId);
        const targetGroup = availableGroups.find((grp) => grp.id === targetGroupId);
        if (!targetGroup) {
          setError('Doelgroep niet gevonden');
          return;
        }
        const currentPilgrimCount = targetGroup.pilgrims?.length || 0;
        const maxGroupSize = trip?.max_group_size || 15;
        if (currentPilgrimCount >= maxGroupSize) {
          setError(
            `Groep ${targetGroup.group_name} is vol (${currentPilgrimCount}/${maxGroupSize}). Verwijder eerst een pelgrim uit deze groep.`,
          );
          return;
        }
        await movePilgrim.mutateAsync([
          { pilgrimId, fromGroupId: groupId, toGroupId: targetGroupId, tripId },
        ]);
      } catch (err) {
        reportRepositoryError('groepen.handleMovePilgrim', err);
        setError('Er is een fout opgetreden bij het verplaatsen van de pelgrim');
      } finally {
        setMovingPilgrim(null);
      }
    },
    [availableGroups, trip, groupId, movePilgrim, tripId],
  );

  const handleAddPilgrimClick = useCallback(() => {
    if (isTripArchived(trip)) {
      setError('Pelgrims kunnen niet worden toegevoegd aan groepen van gearchiveerde reizen');
      return;
    }
    setShowAddPilgrimModal(true);
  }, [trip]);

  const handleAddPilgrimToGroup = useCallback(
    async (pilgrimId: string) => {
      try {
        setAddingPilgrim(pilgrimId);
        const capacityError = resolveGroupCapacityError(pilgrims.length, trip);
        if (capacityError) {
          setError(capacityError);
          return;
        }
        await assignPilgrim.mutateAsync([{ groupId, pilgrimId, tripId }]);
      } catch (err) {
        reportRepositoryError('groepen.handleAddPilgrimToGroup', err);
        setError('Er is een fout opgetreden bij het toevoegen van de pelgrim');
      } finally {
        setAddingPilgrim(null);
      }
    },
    [pilgrims.length, trip, groupId, assignPilgrim, tripId],
  );

  // ---------------------------------------------------------------------------
  // Group deletion handlers
  // ---------------------------------------------------------------------------

  const handleConfirmDeleteGroup = useCallback(async () => {
    if (!group) {
      return;
    }
    try {
      setDeletingGroup(true);
      for (const pilgrim of pilgrims) {
        await removePilgrim.mutateAsync([groupId, pilgrim.id]);
      }
      await deleteGroup.mutateAsync(groupId);
      router.push(`/dashboard/organisator/reizen/${tripId}`);
    } catch (err) {
      reportRepositoryError('groepen.handleConfirmDeleteGroup', err);
      setError('Er is een fout opgetreden bij het verwijderen van de groep');
    } finally {
      setDeletingGroup(false);
      setShowDeleteGroupModal(false);
    }
  }, [group, pilgrims, groupId, removePilgrim, deleteGroup, router, tripId]);

  const handlePilgrimRowClick = useCallback(
    (pilgrim: Pilgrim) => {
      if (!isEditing) {
        router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`);
      }
    },
    [isEditing, router],
  );

  const handlePilgrimsTableSort = useCallback(
    (field: string) => {
      if (field === 'first_name' || field === 'last_name') {
        handleSort(field);
      }
    },
    [handleSort],
  );

  // ---------------------------------------------------------------------------
  // Early returns
  // ---------------------------------------------------------------------------

  const pageState = renderPageState(loading, pageError, group);
  if (pageState) {
    return pageState;
  }

  // After the early return above, group is guaranteed to be non-null
  if (!group) {
    return null;
  }

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  const isArchived = isTripArchived(trip);

  const pilgrimColumns = buildPilgrimColumns({
    isEditing,
    group,
    availableGroups,
    trip,
    movingPilgrim,
    removingPilgrim,
    onMovePilgrim: handleMovePilgrim,
    onRemovePilgrimClick: handleRemovePilgrimClick,
  });

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />

      <PageContainer>
        <GroupPageHeader
          isEditing={isEditing}
          isArchived={isArchived}
          groupName={group.group_name}
          onEditClick={handleEditClick}
        />

        <GroupInfoCard
          isEditing={isEditing}
          group={group}
          editGroupName={editGroupName}
          editGuideId={editGuideId}
          availableGuides={availableGuides}
          saving={saving}
          deletingGroup={deletingGroup}
          onEditGroupNameChange={setEditGroupName}
          onEditGuideIdChange={setEditGuideId}
          onDelete={() => setShowDeleteGroupModal(true)}
          onCancel={handleCancelEdit}
          onSave={handleSaveChanges}
        />

        {/* Pilgrims Section */}
        <div className="rounded-lg bg-white shadow">
          <PilgrimsTableHeader
            pilgrimCount={pilgrims.length}
            searchTerm={searchTerm}
            isArchived={isArchived}
            onSearchChange={setSearchTerm}
            onAddPilgrimClick={handleAddPilgrimClick}
          />
          <div className="p-6">
            <PilgrimsTableBody
              filteredPilgrims={filteredPilgrims}
              sortedPilgrims={sortedPilgrims}
              searchTerm={searchTerm}
              isEditing={isEditing}
              sortField={sortField}
              sortDirection={sortDirection}
              columns={pilgrimColumns}
              onRowClick={handlePilgrimRowClick}
              onSort={handlePilgrimsTableSort}
            />
          </div>
        </div>
      </PageContainer>

      <AddPilgrimModal
        isOpen={showAddPilgrimModal}
        availablePilgrims={availablePilgrims}
        addingPilgrim={addingPilgrim}
        onAddPilgrim={handleAddPilgrimToGroup}
        onClose={() => setShowAddPilgrimModal(false)}
      />

      <ConfirmationModal
        isOpen={showRemoveConfirmModal}
        title="Pelgrim verwijderen uit groep"
        message={`Weet je zeker dat je ${pilgrimToRemove?.name} uit deze groep wilt verwijderen?`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        onConfirm={handleConfirmRemovePilgrim}
        onCancel={() => {
          setShowRemoveConfirmModal(false);
          setPilgrimToRemove(null);
        }}
        isLoading={removingPilgrim !== null}
      />

      <ConfirmationModal
        isOpen={showDeleteGroupModal}
        title="Groep verwijderen"
        message={`Weet je zeker dat je de groep "${group?.group_name}" wilt verwijderen? Alle pelgrims worden uit de groep verwijderd maar blijven wel in de reis.`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        onConfirm={handleConfirmDeleteGroup}
        onCancel={() => setShowDeleteGroupModal(false)}
        isLoading={deletingGroup}
      />
    </div>
  );
}
