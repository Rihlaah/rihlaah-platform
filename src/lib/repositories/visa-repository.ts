/**
 * Browser repository for the visa board (card #291): reads the `visa_board`
 * view and `pilgrim_visas` under RLS, writes through the two visa RPCs.
 * RPC and delete failures surface as `VisaRpcError` with Dutch messages.
 */
import { supabase } from '@/lib/supabase/client';
import { toVisaRpcError } from '@/lib/visa/visa-labels';

import type {
  PilgrimVisa,
  SavePilgrimVisaInput,
  SetTripPilgrimVisaStatusInput,
  VisaBoardRow,
} from '@/lib/types/visa-board';

function toStatusRpcArguments(input: SetTripPilgrimVisaStatusInput) {
  return {
    p_trip_pilgrim_id: input.tripPilgrimId,
    p_status: input.status,
    p_expected_status: input.expectedStatus,
    p_visa_id: input.visaId ?? null,
    p_new_expiry_date: input.newExpiryDate ?? null,
    p_new_visa_number: input.newVisaNumber ?? null,
    p_new_document_id: input.newDocumentId ?? null,
  };
}

function toSaveVisaRpcArguments(input: SavePilgrimVisaInput) {
  return {
    p_pilgrim_id: input.pilgrimId,
    p_expiry_date: input.expiryDate ?? null,
    p_visa_number: input.visaNumber ?? null,
    p_document_id: input.documentId ?? null,
    p_visa_id: input.visaId ?? null,
  };
}

export const visaService = {
  async getBoardByOrganizationId(organizationId: string): Promise<VisaBoardRow[]> {
    const { data, error } = await supabase
      .from('visa_board')
      .select('*')
      .eq('organization_id', organizationId)
      .order('trip_start_date')
      .order('last_name');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    return (data ?? []) as VisaBoardRow[];
  },

  async getBoardByPilgrimId(pilgrimId: string): Promise<VisaBoardRow[]> {
    const { data, error } = await supabase
      .from('visa_board')
      .select('*')
      .eq('pilgrim_id', pilgrimId)
      .order('trip_start_date');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    return (data ?? []) as VisaBoardRow[];
  },

  async setTripPilgrimVisaStatus(input: SetTripPilgrimVisaStatusInput): Promise<VisaBoardRow> {
    const { data, error } = await supabase.rpc(
      'rpc_set_trip_pilgrim_visa_status',
      toStatusRpcArguments(input),
    );

    if (error) {
      throw toVisaRpcError(error);
    }
    return data as VisaBoardRow;
  },

  async getPilgrimVisas(pilgrimId: string): Promise<PilgrimVisa[]> {
    const { data, error } = await supabase
      .from('pilgrim_visas')
      .select('*')
      .eq('pilgrim_id', pilgrimId)
      .order('expiry_date', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }
    return (data ?? []) as PilgrimVisa[];
  },

  async savePilgrimVisa(input: SavePilgrimVisaInput): Promise<PilgrimVisa> {
    const { data, error } = await supabase.rpc(
      'rpc_save_pilgrim_visa',
      toSaveVisaRpcArguments(input),
    );

    if (error) {
      throw toVisaRpcError(error);
    }
    return data as PilgrimVisa;
  },

  async deletePilgrimVisa(visaId: string): Promise<void> {
    const { error } = await supabase.from('pilgrim_visas').delete().eq('id', visaId);

    if (error) {
      throw toVisaRpcError(error);
    }
  },
};
