'use client';

import { useCallback, useState } from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { formatPilgrimCount } from '@/lib/visa/visa-board-copy';
import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { toVisaRpcError, VISA_COLUMN_LABELS } from '@/lib/visa/visa-labels';
import { useSetTripPilgrimVisaStatus } from '@/hooks/queries/useVisaBoard';

import { showUndoToast, showVisaErrorToast, showVisaSuccessToast } from './UndoToast';

import type {
  BoardColumn,
  SetTripPilgrimVisaStatusInput,
  VisaBoardRow,
} from '@/lib/types/visa-board';
import type { VisaRpcError } from '@/lib/visa/visa-labels';

export type PendingMoves = Partial<Record<string, BoardColumn>>;

export interface VisaBoardActions {
  pendingMoves: PendingMoves;
  selectedIds: ReadonlySet<string>;
  toggleSelected: (tripPilgrimId: string) => void;
  clearSelected: (tripPilgrimIds: string[]) => void;
  moveCard: (row: VisaBoardRow, target: BoardColumn) => void;
  requestRows: (rows: VisaBoardRow[]) => Promise<void>;
  approveTarget: VisaBoardRow | null;
  closeApprove: () => void;
  submitApproval: (input: SetTripPilgrimVisaStatusInput) => Promise<void>;
  rejectTarget: VisaBoardRow | null;
  openReject: (row: VisaBoardRow) => void;
  cancelReject: () => void;
  confirmReject: () => Promise<void>;
}

type ExecuteChange = (
  input: SetTripPilgrimVisaStatusInput,
  displayColumn: BoardColumn,
) => Promise<VisaRpcError | null>;

function toError(error: unknown): VisaRpcError {
  return toVisaRpcError(error instanceof Error ? error : { message: String(error) });
}

function usePendingMoves() {
  const [pendingMoves, setPendingMoves] = useState<PendingMoves>({});
  const markPending = useCallback((ids: string[], target: BoardColumn) => {
    setPendingMoves((previous) => ({
      ...previous,
      ...Object.fromEntries(ids.map((id) => [id, target])),
    }));
  }, []);
  const clearPending = useCallback((id: string) => {
    setPendingMoves((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }, []);
  return { pendingMoves, markPending, clearPending };
}

function useSelection() {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }, []);
  const clearSelected = useCallback((ids: string[]) => {
    setSelectedIds((previous) => new Set([...previous].filter((id) => !ids.includes(id))));
  }, []);
  return { selectedIds, toggleSelected, clearSelected };
}

/** Runs one status change with the pending style; returns the error instead of throwing. */
function useExecuteChange(pending: ReturnType<typeof usePendingMoves>): ExecuteChange {
  const { mutateAsync } = useSetTripPilgrimVisaStatus();
  const queryClient = useQueryClient();
  const { markPending, clearPending } = pending;
  return useCallback(
    async (input, displayColumn) => {
      markPending([input.tripPilgrimId], displayColumn);
      try {
        await mutateAsync(input);
        return null;
      } catch (error) {
        const visaError = toError(error);
        if (visaError.code === 'VISA_STATUS_CHANGED_ELSEWHERE') {
          await queryClient.invalidateQueries({ queryKey: queryKeys.visaBoard.root });
        }
        return visaError;
      } finally {
        clearPending(input.tripPilgrimId);
      }
    },
    [mutateAsync, queryClient, markPending, clearPending],
  );
}

function buildUndoInput(row: VisaBoardRow, movedTo: BoardColumn): SetTripPilgrimVisaStatusInput {
  return {
    tripPilgrimId: row.trip_pilgrim_id,
    status: row.visa_status,
    expectedStatus: movedTo,
    ...(row.visa_status === 'approved' ? { visaId: row.linked_visa_id } : {}),
  };
}

function useMoveWithUndo(execute: ExecuteChange) {
  return useCallback(
    async (row: VisaBoardRow, target: BoardColumn) => {
      const input = {
        tripPilgrimId: row.trip_pilgrim_id,
        status: target,
        expectedStatus: row.visa_status,
      };
      const error = await execute(input, target);
      if (error) {
        showVisaErrorToast(error.message);
        return;
      }
      const message = `${pilgrimFullName(row)} verplaatst naar ${VISA_COLUMN_LABELS[target]}`;
      showUndoToast(message, () => {
        void execute(buildUndoInput(row, target), row.board_column).then((undoError) => {
          if (undoError) {
            showVisaErrorToast(undoError.message);
          }
        });
      });
    },
    [execute],
  );
}

function showBulkResult(total: number, failedNames: string[]): void {
  const succeeded = total - failedNames.length;
  if (succeeded > 0) {
    showVisaSuccessToast(`${succeeded} van ${formatPilgrimCount(total)} op aangevraagd gezet`);
  }
  if (failedNames.length > 0) {
    showVisaErrorToast(`Niet gelukt voor: ${failedNames.join(', ')}`);
  }
}

function useRequestRows(
  execute: ExecuteChange,
  markPending: (ids: string[], target: BoardColumn) => void,
  clearSelected: (ids: string[]) => void,
) {
  return useCallback(
    async (rows: VisaBoardRow[]) => {
      const ids = rows.map((row) => row.trip_pilgrim_id);
      markPending(ids, 'requested');
      const failedNames: string[] = [];
      for (const row of rows) {
        const input = { tripPilgrimId: row.trip_pilgrim_id, status: 'requested' as const };
        const error = await execute({ ...input, expectedStatus: row.visa_status }, 'requested');
        if (error) {
          failedNames.push(pilgrimFullName(row));
        }
      }
      clearSelected(ids);
      showBulkResult(rows.length, failedNames);
    },
    [execute, markPending, clearSelected],
  );
}

function useApproval(execute: ExecuteChange) {
  const [approveTarget, setApproveTarget] = useState<VisaBoardRow | null>(null);
  const submitApproval = useCallback(
    async (input: SetTripPilgrimVisaStatusInput) => {
      const error = await execute(input, 'approved');
      if (error) {
        throw error;
      }
      setApproveTarget(null);
      showVisaSuccessToast('Visum goedgekeurd');
    },
    [execute],
  );
  const closeApprove = useCallback(() => setApproveTarget(null), []);
  return { approveTarget, setApproveTarget, submitApproval, closeApprove };
}

function useRejection(execute: ExecuteChange) {
  const [rejectTarget, setRejectTarget] = useState<VisaBoardRow | null>(null);
  const confirmReject = useCallback(async () => {
    if (!rejectTarget) {
      return;
    }
    setRejectTarget(null);
    const input = {
      tripPilgrimId: rejectTarget.trip_pilgrim_id,
      status: 'rejected' as const,
      expectedStatus: rejectTarget.visa_status,
    };
    const error = await execute(input, 'to_request');
    if (error) {
      showVisaErrorToast(error.message);
    }
  }, [execute, rejectTarget]);
  const openReject = useCallback((row: VisaBoardRow) => setRejectTarget(row), []);
  const cancelReject = useCallback(() => setRejectTarget(null), []);
  return { rejectTarget, openReject, cancelReject, confirmReject };
}

/** All board state that is not server data: pending moves, selection and dialogs. */
export function useVisaBoardActions(): VisaBoardActions {
  const pending = usePendingMoves();
  const selection = useSelection();
  const execute = useExecuteChange(pending);
  const moveWithUndo = useMoveWithUndo(execute);
  const requestRows = useRequestRows(execute, pending.markPending, selection.clearSelected);
  const approval = useApproval(execute);
  const rejection = useRejection(execute);
  const { setApproveTarget } = approval;

  const moveCard = useCallback(
    (row: VisaBoardRow, target: BoardColumn) => {
      if (target === row.board_column) {
        return;
      }
      if (target === 'approved') {
        setApproveTarget(row);
        return;
      }
      void moveWithUndo(row, target);
    },
    [moveWithUndo, setApproveTarget],
  );

  return {
    pendingMoves: pending.pendingMoves,
    ...selection,
    moveCard,
    requestRows,
    approveTarget: approval.approveTarget,
    closeApprove: approval.closeApprove,
    submitApproval: approval.submitApproval,
    ...rejection,
  };
}
