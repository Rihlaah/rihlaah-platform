'use client';

import { useEffect, useState } from 'react';
import { useParams,useRouter } from 'next/navigation';

import { createAuthUser } from '@/lib/auth/auth-admin';
import {
  organisatieService,
  organisatorService,
  organizationSubscriptionService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

import type {
  Organisatie,
  OrganisatieFormData,
  Organisator,
  OrganisatorFormData,
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  SubscriptionPlan,
} from '@/lib/types';
import type { User } from '@supabase/supabase-js';

export default function OrganisatieProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<any>(null); // Database user for created_by
  const [loading, setLoading] = useState(true);
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null);
  const [organisators, setOrganisators] = useState<Organisator[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showAddOrganisator, setShowAddOrganisator] = useState(false);
  const [newOrganisator, setNewOrganisator] = useState<OrganisatorFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
  });

  // Subscription state
  const [subscription, setSubscription] = useState<OrganizationSubscriptionWithDetails | null>(
    null,
  );
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [editingSubscription, setEditingSubscription] = useState(false);
  const [subscriptionFormData, setSubscriptionFormData] =
    useState<OrganizationSubscriptionFormData>({
      plan_id: '',
      start_datum: '',
      eind_datum: '',
      status: 'actief',
    });
  const [subscriptionSaving, setSubscriptionSaving] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState('');
  const [subscriptionSuccess, setSubscriptionSuccess] = useState('');

  // Delete state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Organisator limit state

  // Modal state for subscription error
  const [showSubscriptionErrorModal, setShowSubscriptionErrorModal] = useState(false);
  const [organisatorLimit, setOrganisatorLimit] = useState<{
    current: number;
    max: number | null;
  } | null>(null);

  const router = useRouter();
  const params = useParams();
  const organisatieId = params.id as string;

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);

      if (!user) {
        router.push('/login');
        setLoading(false);
        return;
      }

      // Get database user for created_by tracking
      try {
        const dbUserData = await userService.getById(user.id);
        setDbUser(dbUserData);
      } catch (error) {
        console.error('Error fetching database user:', error);
      }

      setLoading(false);
    };

    getUser();

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      } else {
        setUser(session.user);
      }
    });

    return () => subscription.unsubscribe();
  }, [router]);

  // Load organisatie, organisators, and subscription data
  const loadData = async () => {
    if (!organisatieId) {return;}

    try {
      setLoading(true);
      const [organisatieData, organisatorsData, plansData] = await Promise.all([
        organisatieService.getById(organisatieId),
        organisatorService.getByOrganisatieId(organisatieId),
        subscriptionPlanService.getAll(),
      ]);

      setOrganisatie(organisatieData);
      setOrganisators(organisatorsData);
      setSubscriptionPlans(plansData);

      // Check if organisation status is consistent with subscription
      // If organisation is active but has no active subscription, deactivate it
      if (organisatieData.status === 'actief') {
        const hasActiveSubscription =
          await organizationSubscriptionService.hasActiveSubscription(organisatieId);
        if (!hasActiveSubscription) {
          console.log(`⚠️ Organisation is active but has no active subscription - deactivating...`);
          try {
            await organisatieService.update(organisatieId, { status: 'inactief' });
            console.log(
              `✅ Organisation automatically deactivated due to missing active subscription`,
            );
            // Reload data after status change
            const updatedOrganisatie = await organisatieService.getById(organisatieId);
            setOrganisatie(updatedOrganisatie);
            const updatedOrganisators = await organisatorService.getByOrganisatieId(organisatieId);
            setOrganisators(updatedOrganisators);
          } catch (fixError) {
            console.error('Error deactivating organisation:', fixError);
          }
        }
      }

      // If organisation is inactive, ensure all organisators are also inactive
      if (organisatieData.status === 'inactief') {
        const activeCount = organisatorsData.filter((o) => o.status === 'actief').length;
        if (activeCount > 0) {
          console.log(
            `⚠️ Organisation is inactive but has ${activeCount} active organisator(s) - fixing...`,
          );
          try {
            const result = await organisatieService.ensureOrganisatorsInactive(organisatieId);
            if (result.deactivated > 0) {
              console.log(`✅ Fixed: ${result.deactivated} organisator(s) deactivated`);
              // Reload organisators after fix
              const updatedOrganisators =
                await organisatorService.getByOrganisatieId(organisatieId);
              setOrganisators(updatedOrganisators);
            }
          } catch (fixError) {
            console.error('Error ensuring organisators are inactive:', fixError);
          }
        }
      }

      // Load organisator limit information
      try {
        const currentCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);

        // Get limits via API route (server-side)
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.access_token) {
          const limitsResponse = await fetch(
            `/api/subscription-plans/limits?organisatie_id=${organisatieId}`,
            {
              headers: {
                Authorization: `Bearer ${session.access_token}`,
              },
            },
          );

          if (limitsResponse.ok) {
            const { limits } = await limitsResponse.json();
            console.log('Organisator limit data:', { currentCount, limits });

            setOrganisatorLimit({
              current: currentCount,
              max: limits?.maxOrganisatoren || null,
            });
          } else {
            throw new Error('Failed to fetch limits');
          }
        } else {
          throw new Error('No session found');
        }
      } catch (limitError) {
        console.error('Error loading organisator limit:', limitError);
        // Set fallback limit data
        const currentCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);
        setOrganisatorLimit({
          current: currentCount,
          max: null,
        });
      }

      // Load subscription data for this organization
      try {
        console.log('Loading subscription for organisation ID:', organisatieId);
        const activeSubscription =
          await organizationSubscriptionService.getByOrganisatieId(organisatieId);
        console.log('Active subscription loaded:', activeSubscription);
        console.log('Active subscription type:', typeof activeSubscription);
        console.log('Is array:', Array.isArray(activeSubscription));

        // Fix: Ensure we have a single object, not an array
        const subscriptionData =
          Array.isArray(activeSubscription) && activeSubscription.length > 0
            ? activeSubscription[0]
            : activeSubscription;

        console.log('Setting subscription state to:', subscriptionData);
        setSubscription(subscriptionData);

        // Check if loaded subscription is expired (even if status is 'actief')
        // This check happens AFTER the subscription is loaded, so we can verify the end date
        if (
          subscriptionData &&
          subscriptionData.status === 'actief' &&
          subscriptionData.eind_datum
        ) {
          // Get today's date in YYYY-MM-DD format using local timezone (not UTC)
          const today = new Date();
          const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
          const endDate = subscriptionData.eind_datum;

          console.log(
            `🔍 Checking subscription expiry: eind_datum=${endDate}, today=${todayString}`,
          );

          // A subscription is expired if eind_datum < today (not inclusive)
          // So if eind_datum is 2025-11-02 and today is 2025-11-03, it's expired
          if (endDate < todayString) {
            console.log(
              `⚠️ Subscription ${subscriptionData.id} has expired end date (${endDate} < ${todayString}) - deactivating subscription and organisation...`,
            );
            try {
              // First, deactivate the subscription itself
              await organizationSubscriptionService.update(subscriptionData.id, {
                status: 'inactief',
              });
              console.log(
                `✅ Subscription ${subscriptionData.id} automatically deactivated due to expired end date`,
              );

              // Then, if organisation is active, deactivate it too
              if (organisatieData.status === 'actief') {
                console.log(
                  `🔄 Deactivating organisation ${organisatieId} due to expired subscription`,
                );
                await organisatieService.update(organisatieId, { status: 'inactief' });
                console.log(
                  `✅ Organisation automatically deactivated due to expired subscription`,
                );
              }

              // Reload data after status changes
              const updatedOrganisatie = await organisatieService.getById(organisatieId);
              setOrganisatie(updatedOrganisatie);
              const updatedOrganisators =
                await organisatorService.getByOrganisatieId(organisatieId);
              setOrganisators(updatedOrganisators);

              // Reload subscription data
              const updatedSubscription =
                await organizationSubscriptionService.getByOrganisatieId(organisatieId);
              const subscriptionDataUpdated =
                Array.isArray(updatedSubscription) && updatedSubscription.length > 0
                  ? updatedSubscription[0]
                  : updatedSubscription;
              setSubscription(subscriptionDataUpdated);
            } catch (fixError) {
              console.error('Error deactivating subscription and/or organisation:', fixError);
            }
          } else {
            console.log(`✅ Subscription is still valid (${endDate} >= ${todayString})`);
          }
        }
      } catch (subError) {
        console.error('Error loading subscription:', subError);
        console.error('Subscription error details:', {
          message: subError instanceof Error ? subError.message : 'Unknown error',
          stack: subError instanceof Error ? subError.stack : undefined,
          error: subError,
        });
        // Don't set error for subscription loading failure, just log it
      }
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Er is een fout opgetreden bij het laden van de gegevens.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, organisatieId]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!organisatie) {return;}

    const { name, value } = e.target;
    setOrganisatie((prev) =>
      prev
        ? {
            ...prev,
            [name]: value,
          }
        : null,
    );
  };

  const handleSave = async () => {
    if (!organisatie) {return;}

    try {
      setSaving(true);
      setError('');

      console.log('Starting save process...');
      console.log('Organisatie data:', organisatie);
      console.log('📝 Status in organisatie object:', organisatie.status);

      // Update organisatie
      const result = await organisatieService.update(organisatie.id, {
        bedrijfsnaam: organisatie.bedrijfsnaam,
        adres: organisatie.adres,
        email: organisatie.email,
        postcode: organisatie.postcode,
        telefoon: organisatie.telefoon,
        plaats: organisatie.plaats,
        mobiel: organisatie.mobiel,
        status: organisatie.status,
        contactVoornaam: organisatie.contact_voornaam,
        contactAchternaam: organisatie.contact_achternaam,
        contactMobiel: organisatie.contact_mobiel,
        contactEmail: organisatie.contact_email,
        iban: organisatie.iban,
        btwNummer: organisatie.btw_nummer,
        facturatieEmail: organisatie.facturatie_email,
        kvkNummer: organisatie.kvk_nummer,
        abonnementsplan: organisatie.abonnementsplan ?? undefined,
      });

      console.log('Save successful:', result);
      setEditing(false);

      // Reload data to refresh organisators list after status change
      await loadData();
    } catch (error) {
      console.error('Error saving organisatie:', error);
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error: error,
      });

      // Check if error is about missing active subscription
      if (error instanceof Error && error.message === 'NO_ACTIVE_SUBSCRIPTION') {
        setShowSubscriptionErrorModal(true);
        setError(''); // Clear general error as we show modal
      } else {
        setError(
          `Er is een fout opgetreden bij het opslaan: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddOrganisator = async () => {
    if (!organisatie) {return;}

    try {
      setSaving(true);
      setError('');

      // Ensure we have dbUser - if not, fetch it now
      let creatorId = dbUser?.id;
      if (!creatorId && user) {
        console.log('[handleAddOrganisator] dbUser not available, fetching now...');
        try {
          const dbUserData = await userService.getById(user.id);
          creatorId = dbUserData?.id || null;
          console.log('[handleAddOrganisator] Fetched dbUser:', {
            id: creatorId,
            role: dbUserData?.role,
          });
        } catch (error) {
          console.error('[handleAddOrganisator] Error fetching dbUser:', error);
        }
      }

      console.log('[handleAddOrganisator] Creating organisator with createdBy:', creatorId);

      // Generate a random secure password for the auth user
      // This password will be replaced when the user activates their account
      const randomPassword = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');

      // Create auth user first with random password
      const authUserId = await createAuthUser(newOrganisator.email, randomPassword);

      // Create organisator with user account (this will check the limit)
      // Pass creatorId as createdBy if admin is creating this user
      // Admin can skip limit check (they have full access)
      const result = await organisatorService.createWithUser(
        organisatie.id,
        newOrganisator,
        authUserId,
        creatorId || null,
        true,
      );

      console.log('[handleAddOrganisator] Organisator with user created:', result);

      // Send activation email with Rihlaah branding
      try {
        const emailResponse = await fetch('/api/auth/send-organizer-activation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: newOrganisator.email,
            firstName: newOrganisator.voornaam || 'Beste gebruiker',
          }),
        });

        if (!emailResponse.ok) {
          const errorData = await emailResponse.json();
          console.error('[handleAddOrganisator] Failed to send activation email:', errorData.error);
          // Don't fail the whole operation if email fails, but log it
        } else {
          console.log('[handleAddOrganisator] Activation email sent successfully');
        }
      } catch (emailError) {
        console.error('[handleAddOrganisator] Error sending activation email:', emailError);
        // Don't fail the whole operation if email fails
      }

      // Reload organisators
      const organisatorsData = await organisatorService.getByOrganisatieId(organisatie.id);
      setOrganisators(organisatorsData);

      // Reset form
      setNewOrganisator({
        voornaam: '',
        achternaam: '',
        email: '',
        mobiel: '',
        status: 'actief',
      });
      setShowAddOrganisator(false);
    } catch (error) {
      console.error('Error adding organisator:', error);

      // Check if it's a limit error
      if (error instanceof Error && error.message.includes('abonnementsplan')) {
        setError(error.message);
      } else {
        setError('Er is een fout opgetreden bij het toevoegen van de organisator.');
      }
    } finally {
      setSaving(false);
    }
  };

  // Subscription functions
  const handleEditSubscription = () => {
    if (subscription) {
      setSubscriptionFormData({
        plan_id: subscription.plan_id,
        start_datum: subscription.start_datum,
        eind_datum: subscription.eind_datum,
        status: subscription.status,
      });
    } else {
      setSubscriptionFormData({
        plan_id: '',
        start_datum: '',
        eind_datum: '',
        status: 'actief',
      });
    }
    setEditingSubscription(true);
    setSubscriptionError('');
    setSubscriptionSuccess('');
  };

  const handleSubscriptionInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setSubscriptionFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubscriptionSave = async () => {
    if (!organisatie) {return;}

    try {
      setSubscriptionSaving(true);
      setSubscriptionError('');
      setSubscriptionSuccess('');

      let enforcementResult = null;

      if (subscription) {
        // Update existing subscription
        const result = (await organizationSubscriptionService.update(
          subscription.id,
          subscriptionFormData,
        )) as any;
        enforcementResult = result.enforcementResult;
      } else {
        // Create new subscription
        await organizationSubscriptionService.create(subscriptionFormData, organisatie.id);
      }

      // Reload subscription data
      const activeSubscription = await organizationSubscriptionService.getByOrganisatieId(
        organisatie.id,
      );
      setSubscription(activeSubscription);

      // Reload organisator limit data
      await loadData();

      // Show success message with enforcement info if applicable
      let successMessage = 'Abonnement succesvol bijgewerkt.';
      if (enforcementResult && enforcementResult.deactivated > 0) {
        successMessage += ` ${enforcementResult.message}`;
      }

      setSubscriptionSuccess(successMessage);
      setEditingSubscription(false);
    } catch (error) {
      console.error('Error saving subscription:', error);
      setSubscriptionError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSubscriptionSaving(false);
    }
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) {return '-';}
    try {
      const options: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      };
      return new Date(dateString).toLocaleDateString('nl-NL', options);
    } catch (error) {
      console.error('Error formatting date:', dateString, error);
      return '-';
    }
  };

  const formatDateForInput = (dateString: string | null | undefined) => {
    if (!dateString) {return '';}
    try {
      return new Date(dateString).toISOString().split('T')[0];
    } catch (error) {
      console.error('Error formatting date for input:', dateString, error);
      return '';
    }
  };

  // Delete organization handler
  const handleDeleteOrganization = async () => {
    if (deleteConfirmation !== 'verwijder') {
      setError('Je moet "verwijder" typen om de organisatie te verwijderen.');
      return;
    }

    if (!organisatie) {return;}

    try {
      setDeleting(true);
      setError('');

      console.log('Deleting organization:', organisatie.id);

      // Call API route to delete organisatie (uses Supabase admin client)
      const response = await fetch(`/api/organisaties/${organisatie.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete organisatie');
      }

      const result = await response.json();
      console.log('Organization deleted successfully:', result);

      // Show warning if some auth users could not be deleted
      if (result.warning) {
        console.warn('Warning during deletion:', result.details);
        // You can optionally show a warning message to the user here
      }

      router.push('/dashboard/admin/organisaties');
    } catch (error) {
      console.error('Error deleting organization:', error);
      setError(
        `Er is een fout opgetreden bij het verwijderen van de organisatie: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  if (!organisatie) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-800">Organisatie niet gevonden</h1>
          <button
            onClick={() => router.push('/dashboard/admin/organisaties')}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Terug naar organisaties
          </button>
        </div>
      </div>
    );
  }

  // Define columns for organisators table
  const organisatorColumns: Column<Organisator>[] = [
    {
      header: 'Voornaam',
      accessor: 'voornaam',
    },
    {
      header: 'Achternaam',
      accessor: 'achternaam',
    },
    {
      header: 'E-mailadres',
      accessor: 'email',
    },
    {
      header: 'Mobiel',
      render: (item: Organisator) => (
        <span className="text-base text-gray-900">{item.mobiel || '-'}</span>
      ),
    },
    {
      header: 'Status',
      render: (item: Organisator) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${
            item.status === 'actief'
              ? 'bg-green-100 text-green-800'
              : item.status === 'inactief'
                ? 'bg-red-100 text-red-800'
                : 'bg-yellow-100 text-yellow-800'
          }`}
        >
          {item.status}
        </span>
      ),
    },
  ];

  const handleOrganisatorRowClick = (organisator: Organisator) => {
    router.push(`/dashboard/admin/organisaties/${organisatie.id}/organisator/${organisator.id}`);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header/Navigation */}
      <AdminHeader currentPage="organisaties" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title={organisatie.bedrijfsnaam} subtitle="Organisatieprofiel" />
          <div className="flex space-x-4">
            <button
              onClick={() => router.push('/dashboard/admin/organisaties')}
              className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
            >
              Terug
            </button>
            {editing ? (
              <div className="flex space-x-2">
                <button
                  onClick={() => setEditing(false)}
                  className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Opslaan...' : 'Opslaan'}
                </button>
              </div>
            ) : (
              <div className="flex space-x-3">
                <button
                  onClick={() => setEditing(true)}
                  className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
                >
                  Bewerken
                </button>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="rounded-md bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
                >
                  Verwijderen
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <div className="space-y-8">
          {/* Organisatiegegevens */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle title="Organisatiegegevens" className="mb-0" />
              {editing && (
                <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {editing ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Bedrijfsnaam
                  </label>
                  <input
                    type="text"
                    name="bedrijfsnaam"
                    value={organisatie.bedrijfsnaam}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                </div>
              ) : (
                <DataField label="Bedrijfsnaam" value={organisatie.bedrijfsnaam} />
              )}
              {editing ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Adres</label>
                  <input
                    type="text"
                    name="adres"
                    value={organisatie.adres}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                </div>
              ) : (
                <DataField label="Adres" value={organisatie.adres} />
              )}
              {editing ? (
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    E-mail adres
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={organisatie.email}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                </div>
              ) : (
                <DataField label="E-mail adres" value={organisatie.email} />
              )}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Postcode</label>
                {editing ? (
                  <input
                    type="text"
                    name="postcode"
                    value={organisatie.postcode}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.postcode}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Telefoon</label>
                {editing ? (
                  <input
                    type="tel"
                    name="telefoon"
                    value={organisatie.telefoon || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.telefoon || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Plaats</label>
                {editing ? (
                  <input
                    type="text"
                    name="plaats"
                    value={organisatie.plaats}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.plaats}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                {editing ? (
                  <input
                    type="tel"
                    name="mobiel"
                    value={organisatie.mobiel || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.mobiel || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                {editing ? (
                  <select
                    name="status"
                    value={organisatie.status}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="pending">Pending</option>
                  </select>
                ) : (
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      organisatie.status === 'actief'
                        ? 'bg-green-100 text-green-800'
                        : organisatie.status === 'inactief'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {organisatie.status}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Contactpersoon */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle title="Contactpersoon" className="mb-0" />
              {editing && (
                <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Naam</label>
                {editing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      name="contact_voornaam"
                      value={organisatie.contact_voornaam}
                      onChange={handleInputChange}
                      placeholder="Voornaam"
                      className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      name="contact_achternaam"
                      value={organisatie.contact_achternaam}
                      onChange={handleInputChange}
                      placeholder="Achternaam"
                      className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                  </div>
                ) : (
                  <p className="text-gray-800">
                    {organisatie.contact_voornaam} {organisatie.contact_achternaam}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">E-mailadres</label>
                {editing ? (
                  <input
                    type="email"
                    name="contact_email"
                    value={organisatie.contact_email || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.contact_email || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Mobiel</label>
                {editing ? (
                  <input
                    type="tel"
                    name="contact_mobiel"
                    value={organisatie.contact_mobiel || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.contact_mobiel || '-'}</p>
                )}
              </div>
            </div>
          </div>

          {/* Facturatiegegevens */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle title="Facturatiegegevens" className="mb-0" />
              {editing && (
                <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">IBAN</label>
                {editing ? (
                  <input
                    type="text"
                    name="iban"
                    value={organisatie.iban || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.iban || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">BTW-nummer</label>
                {editing ? (
                  <input
                    type="text"
                    name="btw_nummer"
                    value={organisatie.btw_nummer || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.btw_nummer || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">E-mail adres</label>
                {editing ? (
                  <input
                    type="email"
                    name="facturatie_email"
                    value={organisatie.facturatie_email || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.facturatie_email || '-'}</p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">KVK-nummer</label>
                {editing ? (
                  <input
                    type="text"
                    name="kvk_nummer"
                    value={organisatie.kvk_nummer || ''}
                    onChange={handleInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.kvk_nummer || '-'}</p>
                )}
              </div>
            </div>
          </div>

          {/* Abonnementsplan */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle title="Abonnementsplan" className="mb-0" />
              <div className="flex items-center space-x-2">
                {editingSubscription && (
                  <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                  </svg>
                )}
                {!editingSubscription && (
                  <button
                    onClick={handleEditSubscription}
                    className="text-yellow-400 transition-colors hover:text-yellow-600"
                  >
                    <svg className="h-[40px] w-[40px]" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            {subscriptionError && (
              <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                {subscriptionError}
              </div>
            )}

            {subscriptionSuccess && (
              <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-600">
                {subscriptionSuccess}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Huidig plan</label>
                {editingSubscription ? (
                  <select
                    name="plan_id"
                    value={subscriptionFormData.plan_id}
                    onChange={handleSubscriptionInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  >
                    <option value="">Selecteer een plan</option>
                    {subscriptionPlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.naam}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="font-medium text-gray-800">
                    {subscription?.plan?.naam || 'Geen abonnement'}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Startdatum</label>
                {editingSubscription ? (
                  <input
                    type="date"
                    name="start_datum"
                    value={
                      subscriptionFormData.start_datum
                        ? formatDateForInput(subscriptionFormData.start_datum)
                        : ''
                    }
                    onChange={(e) => {
                      const startDate = e.target.value;
                      if (startDate) {
                        // Calculate end date (1 year later)
                        const start = new Date(startDate);
                        const end = new Date(start);
                        end.setFullYear(end.getFullYear() + 1);

                        setSubscriptionFormData((prev) => ({
                          ...prev,
                          start_datum: startDate,
                          eind_datum: end.toISOString().split('T')[0],
                        }));
                      } else {
                        setSubscriptionFormData((prev) => ({ ...prev, start_datum: startDate }));
                      }
                    }}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">
                    {subscription ? formatDate(subscription.start_datum) : '-'}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Einddatum</label>
                {editingSubscription ? (
                  <input
                    type="date"
                    name="eind_datum"
                    value={
                      subscriptionFormData.eind_datum
                        ? formatDateForInput(subscriptionFormData.eind_datum)
                        : ''
                    }
                    onChange={handleSubscriptionInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  />
                ) : (
                  <p className="text-gray-800">
                    {subscription ? formatDate(subscription.eind_datum) : '-'}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                {editingSubscription ? (
                  <select
                    name="status"
                    value={subscriptionFormData.status}
                    onChange={handleSubscriptionInputChange}
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="verlopen">Verlopen</option>
                    <option value="geannuleerd">Geannuleerd</option>
                  </select>
                ) : (
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      subscription?.status === 'actief'
                        ? 'bg-green-100 text-green-800'
                        : subscription?.status === 'verlopen'
                          ? 'bg-red-100 text-red-800'
                          : subscription?.status === 'geannuleerd'
                            ? 'bg-gray-100 text-gray-800'
                            : 'bg-yellow-100 text-yellow-800'
                    }`}
                  >
                    {subscription?.status
                      ? subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1)
                      : 'Geen abonnement'}
                  </span>
                )}
              </div>
            </div>

            {editingSubscription && (
              <div className="mt-6 flex justify-end space-x-3">
                <button
                  onClick={() => setEditingSubscription(false)}
                  className="rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleSubscriptionSave}
                  disabled={subscriptionSaving}
                  className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
                >
                  {subscriptionSaving ? 'Opslaan...' : 'Opslaan'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Organisators */}
        <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <SectionTitle title="Organisator" className="mb-0" />
              <p className="mt-1 text-sm text-gray-600">
                {organisatorLimit
                  ? organisatorLimit.max === -1
                    ? `Actieve organisatoren: ${organisatorLimit.current} (onbeperkt)`
                    : `Actieve organisatoren: ${organisatorLimit.current}/${organisatorLimit.max}`
                  : `Actieve organisatoren: ${organisators.filter((o) => o.status === 'actief').length} (geen abonnement)`}
              </p>
            </div>
            <button
              onClick={() => setShowAddOrganisator(!showAddOrganisator)}
              disabled={
                !!(
                  organisatorLimit &&
                  organisatorLimit.max !== -1 &&
                  organisatorLimit.max !== null &&
                  organisatorLimit.current >= organisatorLimit.max
                )
              }
              className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Toevoegen
            </button>
          </div>

          {/* Add Organisator Form */}
          {showAddOrganisator && (
            <div className="mb-6 rounded-lg bg-gray-50 p-4">
              <h3 className="text-md mb-4 font-medium text-gray-800">
                Nieuwe organisator toevoegen
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
                <input
                  type="text"
                  placeholder="Voornaam"
                  value={newOrganisator.voornaam}
                  onChange={(e) =>
                    setNewOrganisator((prev) => ({ ...prev, voornaam: e.target.value }))
                  }
                  className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                />
                <input
                  type="text"
                  placeholder="Achternaam"
                  value={newOrganisator.achternaam}
                  onChange={(e) =>
                    setNewOrganisator((prev) => ({ ...prev, achternaam: e.target.value }))
                  }
                  className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                />
                <input
                  type="email"
                  placeholder="E-mail"
                  value={newOrganisator.email}
                  onChange={(e) =>
                    setNewOrganisator((prev) => ({ ...prev, email: e.target.value }))
                  }
                  className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                />
                <input
                  type="tel"
                  placeholder="Mobiel"
                  value={newOrganisator.mobiel}
                  onChange={(e) =>
                    setNewOrganisator((prev) => ({ ...prev, mobiel: e.target.value }))
                  }
                  className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                />
                <select
                  value={newOrganisator.status}
                  onChange={(e) =>
                    setNewOrganisator((prev) => ({ ...prev, status: e.target.value }))
                  }
                  className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                >
                  <option value="actief">Actief</option>
                  <option value="inactief">Inactief</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              <div className="mt-4 flex justify-end space-x-2">
                <button
                  onClick={() => setShowAddOrganisator(false)}
                  className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleAddOrganisator}
                  disabled={
                    saving ||
                    !newOrganisator.voornaam ||
                    !newOrganisator.achternaam ||
                    !newOrganisator.email
                  }
                  className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Toevoegen...' : 'Toevoegen'}
                </button>
              </div>
            </div>
          )}

          {/* Organisators Table */}
          {organisators.length > 0 ? (
            <DashboardTable
              data={organisators}
              columns={organisatorColumns}
              onRowClick={handleOrganisatorRowClick}
              getRowId={(item) => item.id}
            />
          ) : (
            <div className="py-8 text-center text-gray-500">
              <svg
                className="mx-auto mb-4 h-12 w-12 text-gray-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z"
                />
              </svg>
              <p className="mb-2 text-lg font-medium text-gray-700">Geen organisators gevonden</p>
              <p className="text-sm text-gray-500">
                Klik op "Toevoegen" om een nieuwe organisator toe te voegen.
              </p>
            </div>
          )}
        </div>
      </PageContainer>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="bg-opacity-50 fixed inset-0 z-50 flex items-center justify-center bg-black">
          <div className="mx-4 w-full max-w-md rounded-lg bg-white p-6">
            <div className="mb-4 flex items-center">
              <div className="mx-auto flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
                <svg
                  className="h-6 w-6 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 19.5c-.77.833.192 2.5 1.732 2.5z"
                  />
                </svg>
              </div>
            </div>

            <div className="mb-6 text-center">
              <h3 className="mb-2 text-lg font-medium text-gray-900">Organisatie verwijderen</h3>
              <p className="mb-4 text-sm text-gray-500">
                Weet je zeker dat je de organisatie <strong>"{organisatie?.bedrijfsnaam}"</strong>{' '}
                wilt verwijderen?
              </p>
              <p className="mb-4 text-sm text-red-600">
                <strong>Waarschuwing:</strong> Dit zal ook alle organisators, gebruikers en
                abonnementen van deze organisatie verwijderen. Deze actie kan niet ongedaan worden
                gemaakt.
              </p>
              <p className="mb-4 text-sm text-gray-700">
                Typ <strong>"verwijder"</strong> om te bevestigen:
              </p>

              <input
                type="text"
                value={deleteConfirmation}
                onChange={(e) => setDeleteConfirmation(e.target.value)}
                placeholder="verwijder"
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-red-500 focus:ring-2 focus:ring-red-500 focus:outline-none"
                autoFocus
              />
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmation('');
                }}
                className="flex-1 rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
                disabled={deleting}
              >
                Annuleren
              </button>
              <button
                onClick={handleDeleteOrganization}
                disabled={deleting || deleteConfirmation !== 'verwijder'}
                className="flex-1 rounded-md bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {deleting ? 'Verwijderen...' : 'Verwijderen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subscription Error Modal */}
      <StandardModal
        isOpen={showSubscriptionErrorModal}
        title="Geen actief abonnement"
        onClose={() => setShowSubscriptionErrorModal(false)}
      >
        <div className="text-center">
          <p className="mb-4 text-lg text-gray-800">
            Organisatie heeft geen actieve abonnementsplan. Activeer het abonnement voor de
            organisatie, om de organisatie te kunnen activeren.
          </p>
        </div>
      </StandardModal>
    </div>
  );
}
