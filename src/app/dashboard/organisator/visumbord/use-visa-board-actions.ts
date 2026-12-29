'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { joinNames } from '@/lib/i18n/format';
import { queryKeys } from '@/lib/query-keys';
import { formatPilgrimCount } from '@/lib/visa/visa-board-copy';
import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { visaErrorText } from '@/lib/visa/visa-error-text';
import { toVisaRpcError } from '@/lib/visa/visa-labels';
import { type VisaText } from '@/lib/visa/visa-text';
import { useSetTripPilgrimVisaStatus } from '@/hooks/queries/useVisaBoard';
import { useVisaText } from '@/hooks/useVisaText';

import { showUndoToast, showVisaErrorToast, showVisaSuccessToast } from './UndoToast';

import type { Translate } from '@/lib/i18n/translate';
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

/** The user-facing text of a failed change, in the language of the board. */
function useErrorText(): (error: VisaRpcError) => string {
  const translate = useTranslations('pilgrims.visas');
  return useCallback(
    (error) => visaErrorText(error, translate as Translate, 'rpcErrors.generic'),
    [translate],
  );
}

function useMoveWithUndo(execute: ExecuteChange) {
  const text = useVisaText();
  const errorText = useErrorText();
  return useCallback(
    async (row: VisaBoardRow, target: BoardColumn) => {
      const input = {
        tripPilgrimId: row.trip_pilgrim_id,
        status: target,
        expectedStatus: row.visa_status,
      };
      const error = await execute(input, target);
      if (error) {
        showVisaErrorToast(errorText(error));
        return;
      }
      const message = text.translate('toast.moved', {
        name: isolateLeftToRight(pilgrimFullName(row), text.locale),
        column: text.translate(`columns.${target}`),
      });
      showUndoToast(message, () => {
        void execute(buildUndoInput(row, target), row.board_column).then((undoError) => {
          if (undoError) {
            showVisaErrorToast(errorText(undoError));
          }
        });
      });
    },
    [execute, text, errorText],
  );
}

function showBulkResult(total: number, failedNames: string[], text: VisaText): void {
  const succeeded = total - failedNames.length;
  if (succeeded > 0) {
    showVisaSuccessToast(
      text.translate('toast.bulkDone', { done: succeeded, total: formatPilgrimCount(total, text) }),
    );
  }
  if (failedNames.length > 0) {
    const names = joinNames(failedNames, text.locale);
    showVisaErrorToast(text.translate('toast.bulkFailed', { names }), true);
  }
}

function useRequestRows(
  execute: ExecuteChange,
  markPending: (ids: string[], target: BoardColumn) => void,
  clearSelected: (ids: string[]) => void,
) {
  const text = useVisaText();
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
      showBulkResult(rows.length, failedNames, text);
    },
    [execute, markPending, clearSelected, text],
  );
}

function useApproval(execute: ExecuteChange) {
  const { translate } = useVisaText();
  const [approveTarget, setApproveTarget] = useState<VisaBoardRow | null>(null);
  const submitApproval = useCallback(
    async (input: SetTripPilgrimVisaStatusInput) => {
      const error = await execute(input, 'approved');
      if (error) {
        throw error;
      }
      setApproveTarget(null);
      showVisaSuccessToast(translate('toast.approved'));
    },
    [execute, translate],
  );
  const closeApprove = useCallback(() => setApproveTarget(null), []);
  return { approveTarget, setApproveTarget, submitApproval, closeApprove };
}

function useRejection(execute: ExecuteChange) {
  const errorText = useErrorText();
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
      showVisaErrorToast(errorText(error));
    }
  }, [execute, rejectTarget, errorText]);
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
