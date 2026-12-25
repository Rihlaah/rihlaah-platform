import { supabase } from '@/lib/supabase/client';

import { subscriptionPlanService } from './subscription-repository';

import type { Organizer, OrganizerFormData } from '@/lib/types';

/** The login and the company of an organizer's `users` row. */
interface OrganizerRowOwner {
  auth_user_id: string | null;
  organization_id: string | null;
}

// ============================================================
// Organizer Repository
// Extracted from lib/database.ts — organizerService
// ============================================================

async function fetchActiveOrganizerCount(organizationId: string): Promise<number> {
  const { count, error } = await supabase
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .contains('role', ['organizer'])
    .eq('status', 'active');

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return count || 0;
}

async function checkOrganizerLimit(
  organizationId: string,
): Promise<{ canAdd: boolean; reason: string | null }> {
  const currentCount = await organizerService.getActiveCountByOrganizationId(organizationId);
  const limits = await subscriptionPlanService.getLimitsForOrganization(organizationId);

  if (!limits) {
    return {
      canAdd: false,
      reason: 'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    };
  }

  if (limits.maxOrganizers === -1) {
    return { canAdd: true, reason: null };
  }

  if (currentCount >= limits.maxOrganizers) {
    return {
      canAdd: false,
      reason: `Uw huidige abonnement staat maximaal ${limits.maxOrganizers} organisator(en) toe. U heeft momenteel ${currentCount} actieve organisator(en). Neem contact op met uw accountmanager om uw abonnement te upgraden.`,
    };
  }

  return { canAdd: true, reason: null };
}

async function removeOrganizerRole(userId: string, currentRoles: string[]): Promise<void> {
  const updatedRoles = currentRoles.filter((role) => role !== 'organizer');

  const { error: updateError } = await supabase
    .from('users')
    .update({ role: updatedRoles, updated_at: new Date().toISOString() })
    .eq('id', userId);

  if (updateError) {
    throw new Error(`Database error: ${updateError.message}`);
  }
}

async function deleteOrganizerUserRecord(userId: string): Promise<void> {
  const { error: deleteError } = await supabase.from('users').delete().eq('id', userId);

  if (deleteError) {
    throw new Error(`Database error: ${deleteError.message}`);
  }
}

export const organizerService = {
  async getByOrganizationId(organizationId: string): Promise<Organizer[]> {
    const { data: usersData, error: usersError } = await supabase
      .from('users')
      .select('*')
      .eq('organization_id', organizationId)
      .contains('role', ['organizer'])
      .order('created_at', { ascending: false });

    if (usersError) {
      throw usersError;
    }

    return (usersData || []) as Organizer[];
  },

  async getById(id: string): Promise<Organizer> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organizer;
  },

  async getActiveCountByOrganizationId(organizationId: string): Promise<number> {
    return fetchActiveOrganizerCount(organizationId);
  },

  async canAddOrganizer(
    organizationId: string,
  ): Promise<{ canAdd: boolean; reason: string | null }> {
    try {
      return await checkOrganizerLimit(organizationId);
    } catch {
      return {
        canAdd: false,
        reason: 'Er is een fout opgetreden bij het controleren van de limiet. Probeer het opnieuw.',
      };
    }
  },

  async enforceActivationLimit(id: string): Promise<void> {
    const { data: currentOrganizer, error: fetchError } = await supabase
      .from('users')
      .select('organization_id, status')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (fetchError) {
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (currentOrganizer.status !== 'active') {
      const limitCheck = await this.canAddOrganizer(currentOrganizer.organization_id);
      if (!limitCheck.canAdd) {
        throw new Error(limitCheck.reason || 'Organizer limiet bereikt');
      }
    }
  },

  /**
   * Card #817: only the rows of this login in this company. The same address can
   * belong to a row in another company, or to the app login of a begeleider or
   * pilgrim; blocking the organizer must not touch those.
   */
  async propagateStatusToUser(
    owner: OrganizerRowOwner,
    formData: Partial<OrganizerFormData>,
  ): Promise<void> {
    if (!owner.auth_user_id || !owner.organization_id) {
      return;
    }
    await supabase
      .from('users')
      .update({
        status: formData.status,
        first_name: formData.first_name,
        last_name: formData.last_name,
        updated_at: new Date().toISOString(),
      })
      .eq('auth_user_id', owner.auth_user_id)
      .eq('organization_id', owner.organization_id)
      .is('login_app_id', null);
  },

  async update(id: string, formData: Partial<OrganizerFormData>): Promise<Organizer> {
    if (formData.status === 'active') {
      await this.enforceActivationLimit(id);
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        first_name: formData.first_name,
        last_name: formData.last_name,
        email: formData.email,
        mobile: formData.mobile,
        status: formData.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .contains('role', ['organizer'])
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    if (formData.status && data) {
      await this.propagateStatusToUser(data, formData);
    }

    return data as Organizer;
  },

  async delete(id: string): Promise<void> {
    const { data: user, error: fetchError } = await supabase
      .from('users')
      .select('id, email, auth_user_id, role, organization_id')
      .eq('id', id)
      .contains('role', ['organizer'])
      .single();

    if (fetchError) {
      throw new Error(`Database error: ${fetchError.message}`);
    }

    if (!user) {
      throw new Error('Organizer not found');
    }

    const currentRoles = Array.isArray(user.role) ? user.role : [user.role];
    const hasMultipleRoles = currentRoles.length > 1;

    if (hasMultipleRoles) {
      await removeOrganizerRole(id, currentRoles);
    } else {
      await deleteOrganizerUserRecord(id);
    }
  },
};
