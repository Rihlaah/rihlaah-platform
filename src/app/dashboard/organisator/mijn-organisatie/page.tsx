'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';

import { createAuthUser } from '@/lib/auth/auth-admin';
import {
  organisatieService,
  organisatorService,
  organizationSubscriptionService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type {
  Organisatie,
  Organisator,
  OrganizationSubscriptionWithDetails,
  SubscriptionPlan,
  UserWithOrganisatie,
} from '@/lib/types';

interface EditFormData {
  bedrijfsnaam?: string;
  adres?: string;
  email?: string;
  postcode?: string;
  telefoon?: string;
  plaats?: string;
  mobiel?: string;
  status?: string;
  contact_voornaam?: string;
  contact_achternaam?: string;
  contact_mobiel?: string;
  contact_email?: string;
  iban?: string;
  btw_nummer?: string;
  facturatie_email?: string;
  kvk_nummer?: string;
  abonnementsplan?: string;
}

interface NewOrganisatorFormData {
  voornaam: string;
  achternaam: string;
  email: string;
  mobiel: string;
  status: string;
}

interface OrganisatorLimit {
  current: number;
  max: number | null;
}

interface SubscriptionLimits {
  maxOrganisatoren?: number;
}

interface LimitsApiResponse {
  limits: SubscriptionLimits;
}

interface CanAddApiResponse {
  canAdd: boolean;
  reason?: string;
}

function buildMappedFormData(editFormData: EditFormData) {
  return {
    bedrijfsnaam: editFormData.bedrijfsnaam,
    adres: editFormData.adres,
    email: editFormData.email,
    postcode: editFormData.postcode,
    telefoon: editFormData.telefoon,
    plaats: editFormData.plaats,
    mobiel: editFormData.mobiel,
    status: editFormData.status,
    contactVoornaam: editFormData.contact_voornaam,
    contactAchternaam: editFormData.contact_achternaam,
    contactMobiel: editFormData.contact_mobiel,
    contactEmail: editFormData.contact_email,
    iban: editFormData.iban,
    btwNummer: editFormData.btw_nummer,
    facturatieEmail: editFormData.facturatie_email,
    kvkNummer: editFormData.kvk_nummer,
    abonnementsplan: editFormData.abonnementsplan,
  };
}

function resolveSubscriptionPlanName(
  subscriptionPlan: SubscriptionPlan | null,
  organisatie: Organisatie | null,
): string {
  if (subscriptionPlan) {
    return subscriptionPlan.naam;
  }
  if (organisatie?.abonnementsplan) {
    return 'Plan wordt geladen...';
  }
  return 'Geen plan gevonden';
}

function resolveSubscriptionDate(
  dateValue: string | null | undefined,
  subscriptionPlan: SubscriptionPlan | null,
): string {
  if (dateValue) {
    return new Date(dateValue).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }
  if (subscriptionPlan) {
    return 'Niet beschikbaar';
  }
  return '-';
}

function resolveOrganisatorStatusClass(status: string): string {
  if (status === 'actief') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactief') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function MijnOrganisatiePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<UserWithOrganisatie | null>(null);
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null);
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan | null>(null);
  const [organizationSubscription, setOrganizationSubscription] =
    useState<OrganizationSubscriptionWithDetails | null>(null);
  const [organisatoren, setOrganisatoren] = useState<Organisator[]>([]);
  const [organisatorLimit, setOrganisatorLimit] = useState<OrganisatorLimit | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [stripeConnecting, setStripeConnecting] = useState(false);
  const [stripeAuthorizing, setStripeAuthorizing] = useState(false);

  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<EditFormData>({});
  const [saving, setSaving] = useState(false);

  const [showAddOrganisator, setShowAddOrganisator] = useState(false);
  const [newOrganisatorData, setNewOrganisatorData] = useState<NewOrganisatorFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
  });
  const [addingOrganisator, setAddingOrganisator] = useState(false);

  const reloadOrganisatoren = useCallback(async (organisatieId: string) => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const [organisatorenData, currentCount, limitsResponse] = await Promise.all([
        organisatorService.getByOrganisatieId(organisatieId),
        organisatorService.getActiveCountByOrganisatieId(organisatieId),
        fetch(`/api/subscription-plans/limits?organisatie_id=${organisatieId}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        }),
      ]);

      let limits: SubscriptionLimits | null = null;
      if (limitsResponse.ok) {
        const data = (await limitsResponse.json()) as LimitsApiResponse;
        limits = data.limits;
      }

      setOrganisatoren(organisatorenData);
      setOrganisatorLimit({
        current: currentCount,
        max: limits?.maxOrganisatoren ?? -1,
      });
    } catch (err: unknown) {
      console.error('Error reloading organisatoren:', err);
    }
  }, []);

  const loadSubscriptionPlan = useCallback(async (planId: string) => {
    try {
      const planData = await subscriptionPlanService.getById(planId);
      setSubscriptionPlan(planData);
    } catch (err: unknown) {
      console.error('Error loading subscription plan:', err);
    }
  }, []);

  const loadOrganisatieData = useCallback(
    async (organisatieId: string) => {
      try {
        const organisatieData = await organisatieService.getById(organisatieId);
        setOrganisatie(organisatieData);

        let subscriptionData = null;
        try {
          subscriptionData =
            await organizationSubscriptionService.getByOrganisatieId(organisatieId);
        } catch (err: unknown) {
          console.error('Error loading organization subscription:', err);
        }

        const actualSubscriptionData = Array.isArray(subscriptionData)
          ? subscriptionData[0]
          : subscriptionData;

        setOrganizationSubscription(actualSubscriptionData ?? null);

        if (actualSubscriptionData?.plan_id) {
          await loadSubscriptionPlan(actualSubscriptionData.plan_id);
        } else if (organisatieData?.abonnementsplan) {
          await loadSubscriptionPlan(organisatieData.abonnementsplan);
        }

        await reloadOrganisatoren(organisatieId);
      } catch (err: unknown) {
        console.error('Error getting organisation data:', err);
      }
    },
    [loadSubscriptionPlan, reloadOrganisatoren],
  );

  const loadUserData = useCallback(async () => {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      router.push('/login');
      return;
    }

    let userData;
    try {
      userData = await userService.getById(authUser.id);
    } catch (err: unknown) {
      console.warn('Join query failed, trying simple query:', err);
      const { data: simpleUserData, error: supabaseError } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', authUser.id)
        .single();

      if (supabaseError) {
        console.error('Simple query also failed:', supabaseError);
        throw supabaseError;
      }
      userData = simpleUserData;
    }

    if (!userData) {
      setPageError('Gebruiker niet gevonden');
      return;
    }

    setUser(userData as UserWithOrganisatie);

    if (userData.organisatie_id) {
      await loadOrganisatieData(userData.organisatie_id as string);
    }
  }, [router, loadOrganisatieData]);

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        setPageError(null);
        await loadUserData();
      } catch (err: unknown) {
        console.error('Error loading data:', err);
        setPageError(
          `Er is een fout opgetreden bij het laden van de gegevens: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
        );
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [loadUserData]);

  useEffect(() => {
    if (user?.organisatie_id) {
      reloadOrganisatoren(user.organisatie_id);
    }
  }, [user?.organisatie_id, reloadOrganisatoren]);

  useEffect(() => {
    const reloadParam = searchParams.get('reload');
    if (reloadParam && user?.organisatie_id) {
      reloadOrganisatoren(user.organisatie_id);
    }
  }, [searchParams, user?.organisatie_id, reloadOrganisatoren]);

  const handleStripeOAuthCode = useCallback(
    async (code: string) => {
      setStripeAuthorizing(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) {
          setPageError('Niet ingelogd');
          setStripeAuthorizing(false);
          return;
        }

        const state = searchParams.get('state');
        const response = await fetch('/api/organizer/stripe-connect/authorize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ code, state: state ?? organisatie?.id }),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { error?: string };
          setPageError(errorData.error ?? 'Fout bij koppelen van Stripe account');
          setStripeAuthorizing(false);
          return;
        }

        if (organisatie?.id) {
          const updatedOrganisatie = await organisatieService.getById(organisatie.id);
          setOrganisatie(updatedOrganisatie);
        }
        router.replace('/dashboard/organisator/mijn-organisatie');
      } catch (err: unknown) {
        console.error('Error authorizing Stripe:', err);
        setPageError('Er is een fout opgetreden bij het koppelen van Stripe');
      } finally {
        setStripeAuthorizing(false);
      }
    },
    [searchParams, organisatie?.id, router],
  );

  useEffect(() => {
    const handleStripeCallback = async () => {
      const stripeConnect = searchParams.get('stripe_connect');
      const code = searchParams.get('code');

      if (stripeConnect === 'success') {
        setStripeAuthorizing(true);
        try {
          if (organisatie?.id) {
            const updatedOrganisatie = await organisatieService.getById(organisatie.id);
            setOrganisatie(updatedOrganisatie);
          }
          router.replace('/dashboard/organisator/mijn-organisatie');
        } catch (err: unknown) {
          console.error('Error reloading organisation after Stripe callback:', err);
          setPageError('Er is een fout opgetreden bij het ophalen van de Stripe status');
        } finally {
          setStripeAuthorizing(false);
        }
      }

      if (code) {
        await handleStripeOAuthCode(code);
      }
    };

    handleStripeCallback();
  }, [searchParams, organisatie?.id, router, handleStripeOAuthCode]);

  const handleConnectStripe = async () => {
    if (!user?.organisatie_id) {
      setPageError('Geen organisatie gevonden');
      return;
    }

    setStripeConnecting(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setPageError('Niet ingelogd');
        setStripeConnecting(false);
        return;
      }

      const response = await fetch('/api/organizer/stripe-connect/onboard-url', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      const contentType = response.headers.get('content-type');
      if (!contentType?.includes('application/json')) {
        const text = await response.text();
        console.error('[Stripe Connect] Non-JSON response:', text.substring(0, 200));
        setPageError(`Server error (${response.status}): ${response.statusText}.`);
        setStripeConnecting(false);
        return;
      }

      if (!response.ok) {
        const errorData = (await response.json().catch(() => ({ error: 'Unknown error' }))) as {
          error?: string;
        };
        setPageError(errorData.error ?? 'Fout bij ophalen van Stripe onboarding URL');
        setStripeConnecting(false);
        return;
      }

      const data = (await response.json()) as { url?: string };
      if (data.url) {
        window.location.href = data.url;
      } else {
        setPageError('Geen Stripe URL ontvangen');
        setStripeConnecting(false);
      }
    } catch (err: unknown) {
      console.error('Error connecting to Stripe:', err);
      setPageError('Er is een fout opgetreden bij het verbinden met Stripe');
      setStripeConnecting(false);
    }
  };

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    if (organisatie) {
      setEditFormData({ ...organisatie } as EditFormData);
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditFormData({});
  };

  const handleInputChange = (field: string, value: string) => {
    setEditFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveSection = async () => {
    if (!organisatie) {
      return;
    }
    setSaving(true);
    try {
      const mappedFormData = buildMappedFormData(editFormData);
      const updatedOrganisatie = await organisatieService.update(organisatie.id, mappedFormData);
      setOrganisatie(updatedOrganisatie);
      setEditingSection(null);
      setEditFormData({});
    } catch (err: unknown) {
      console.error('Error updating organisatie:', err);
      setPageError('Er is een fout opgetreden bij het opslaan van de wijzigingen');
    } finally {
      setSaving(false);
    }
  };

  const checkCanAddOrganisator = async (organisatieId: string, accessToken: string) => {
    const response = await fetch(`/api/organisatoren/can-add?organisatie_id=${organisatieId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = (await response.json()) as { error?: string };
      throw new Error(errorData.error ?? 'Fout bij controleren van limiet');
    }

    return (await response.json()) as CanAddApiResponse;
  };

  const sendActivationEmail = async (email: string, voornaam: string) => {
    try {
      const emailResponse = await fetch('/api/auth/send-organizer-activation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, firstName: voornaam || 'Beste gebruiker' }),
      });

      if (!emailResponse.ok) {
        const errorData = (await emailResponse.json()) as { error?: string };
        console.error('[sendActivationEmail] Failed:', errorData.error);
      }
    } catch (err: unknown) {
      console.error('[sendActivationEmail] Error:', err);
    }
  };

  const handleAddOrganisator = async () => {
    if (!organisatie || !user?.organisatie_id) {
      return;
    }

    setAddingOrganisator(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setPageError('Niet ingelogd');
        return;
      }

      const canAdd = await checkCanAddOrganisator(user.organisatie_id, session.access_token);
      if (!canAdd.canAdd) {
        setPageError(
          canAdd.reason ?? 'Het maximum aantal organisatoren voor dit abonnement is bereikt.',
        );
        return;
      }

      const randomPassword = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
      const authUserId = await createAuthUser(newOrganisatorData.email, randomPassword);

      await organisatorService.createWithUser(
        user.organisatie_id,
        {
          voornaam: newOrganisatorData.voornaam,
          achternaam: newOrganisatorData.achternaam,
          email: newOrganisatorData.email,
          mobiel: newOrganisatorData.mobiel,
          status: newOrganisatorData.status,
        },
        authUserId,
        user.id,
        true,
      );

      await sendActivationEmail(newOrganisatorData.email, newOrganisatorData.voornaam);
      await reloadOrganisatoren(user.organisatie_id);

      setNewOrganisatorData({
        voornaam: '',
        achternaam: '',
        email: '',
        mobiel: '',
        status: 'actief',
      });
      setShowAddOrganisator(false);
    } catch (err: unknown) {
      console.error('Error adding organisator:', err);
      let errorMessage = 'Er is een onbekende fout opgetreden bij het toevoegen van de organisator';
      if (err instanceof Error) {
        errorMessage = err.message;
      } else if (err && typeof err === 'object' && 'message' in err) {
        errorMessage = String((err as Record<string, unknown>).message);
      }
      setPageError(errorMessage);
    } finally {
      setAddingOrganisator(false);
    }
  };

  const handleEditOrganisator = (organisatorId: string) => {
    router.push(`/dashboard/organisator/organisatoren/${organisatorId}`);
  };

  const handleNewOrganisatorInputChange = (field: string, value: string) => {
    setNewOrganisatorData((prev) => ({ ...prev, [field]: value }));
  };

  const isAtOrganisatorLimit = !!(
    organisatorLimit &&
    organisatorLimit.max !== null &&
    organisatorLimit.max !== -1 &&
    organisatorLimit.current >= organisatorLimit.max
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <PageContainer className="py-6">
          <div className="px-4 py-6 sm:px-0">
            <div className="animate-pulse">
              <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
              <div className="space-y-6">
                {[1, 2, 3, 4, 5].map((index) => (
                  <div key={index} className="rounded-lg bg-white p-6 shadow">
                    <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                        <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                        <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (pageError) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <PageContainer className="py-6">
          <div className="px-4 py-6 sm:px-0">
            <div className="rounded-md border border-red-200 bg-red-50 p-4">
              <div className="text-red-700">{pageError}</div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (!organisatie) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <PageContainer className="py-6">
          <div className="px-4 py-6 sm:px-0">
            <div className="rounded-md border border-yellow-200 bg-yellow-50 p-4">
              <div className="text-yellow-700">Geen organisatie gekoppeld aan uw account.</div>
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  const organisatoren_columns: Column<Organisator>[] = [
    { header: 'Voornaam', accessor: 'voornaam' },
    { header: 'Achternaam', accessor: 'achternaam' },
    { header: 'E-mail adres', accessor: 'email' },
    {
      header: 'Mobiel',
      render: (organisator) => organisator.mobiel || '-',
    },
    {
      header: 'Status',
      render: (organisator) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${resolveOrganisatorStatusClass(organisator.status)}`}
        >
          {organisator.status}
        </span>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="mijn-organisatie" />

      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <PageTitle title={organisatie.bedrijfsnaam} />

          <div className="space-y-8">
            {/* Organisatiegegevens */}
            <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Organisatiegegevens" />
                  {editingSection !== 'organisatiegegevens' && (
                    <button
                      type="button"
                      onClick={() => handleEditSection('organisatiegegevens')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <Image src="/icons/Edit_icon.png" alt="Bewerken" width={25} height={30} />
                    </button>
                  )}
                </div>
                {editingSection === 'organisatiegegevens' && (
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Bedrijfsnaam</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="Bedrijfsnaam"
                        value={editFormData.bedrijfsnaam || ''}
                        onChange={(e) => handleInputChange('bedrijfsnaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.bedrijfsnaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">E-mail adres</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="email"
                        aria-label="E-mail adres organisatie"
                        value={editFormData.email || ''}
                        onChange={(e) => handleInputChange('email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.email}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Telefoon</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="tel"
                        aria-label="Telefoon"
                        value={editFormData.telefoon || ''}
                        onChange={(e) => handleInputChange('telefoon', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.telefoon || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Mobiel</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="tel"
                        aria-label="Mobiel organisatie"
                        value={editFormData.mobiel || ''}
                        onChange={(e) => handleInputChange('mobiel', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.mobiel || '-'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Adres</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="Adres"
                        value={editFormData.adres || ''}
                        onChange={(e) => handleInputChange('adres', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.adres}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Postcode</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="Postcode"
                        value={editFormData.postcode || ''}
                        onChange={(e) => handleInputChange('postcode', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.postcode}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Plaats</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="Plaats"
                        value={editFormData.plaats || ''}
                        onChange={(e) => handleInputChange('plaats', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.plaats}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Contactpersoon */}
            <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Contactpersoon" />
                  {editingSection !== 'contactpersoon' && (
                    <button
                      type="button"
                      onClick={() => handleEditSection('contactpersoon')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <Image src="/icons/Edit_icon.png" alt="Bewerken" width={25} height={30} />
                    </button>
                  )}
                </div>
                {editingSection === 'contactpersoon' && (
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Voornaam</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="text"
                        aria-label="Voornaam contactpersoon"
                        value={editFormData.contact_voornaam || ''}
                        onChange={(e) => handleInputChange('contact_voornaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.contact_voornaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Achternaam</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="text"
                        aria-label="Achternaam contactpersoon"
                        value={editFormData.contact_achternaam || ''}
                        onChange={(e) => handleInputChange('contact_achternaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.contact_achternaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">Mobiel</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="tel"
                        aria-label="Mobiel contactpersoon"
                        value={editFormData.contact_mobiel || ''}
                        onChange={(e) => handleInputChange('contact_mobiel', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.contact_mobiel || '-'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">E-mailadres</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="email"
                        aria-label="E-mailadres contactpersoon"
                        value={editFormData.contact_email || ''}
                        onChange={(e) => handleInputChange('contact_email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.contact_email || '-'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Facturatiegegevens */}
            <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <SectionTitle title="Facturatiegegevens" />
                  {editingSection !== 'facturatiegegevens' && (
                    <button
                      type="button"
                      onClick={() => handleEditSection('facturatiegegevens')}
                      className="transition-opacity hover:opacity-80"
                    >
                      <Image src="/icons/Edit_icon.png" alt="Bewerken" width={25} height={30} />
                    </button>
                  )}
                </div>
                {editingSection === 'facturatiegegevens' && (
                  <div className="flex space-x-2">
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
                    >
                      Annuleer
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">IBAN</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="IBAN"
                        value={editFormData.iban || ''}
                        onChange={(e) => handleInputChange('iban', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.iban || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">E-mail adres</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="email"
                        aria-label="Facturatie e-mail adres"
                        value={editFormData.facturatie_email || ''}
                        onChange={(e) => handleInputChange('facturatie_email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.facturatie_email || '-'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <div>
                    <p className="mb-1 font-bold text-gray-800">BTW-nummer</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="BTW-nummer"
                        value={editFormData.btw_nummer || ''}
                        onChange={(e) => handleInputChange('btw_nummer', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.btw_nummer || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="mb-1 font-bold text-gray-800">KVK-nummer</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        aria-label="KVK-nummer"
                        value={editFormData.kvk_nummer || ''}
                        onChange={(e) => handleInputChange('kvk_nummer', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
                      />
                    ) : (
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {organisatie.kvk_nummer || '-'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Abonnementsplan */}
            <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
              <SectionTitle title="Abonnementsplan" className="mb-6" />

              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <div>
                  <p className="mb-1 font-bold text-gray-800">Huidig plan</p>
                  <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                    {resolveSubscriptionPlanName(subscriptionPlan, organisatie)}
                  </p>
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Startdatum</p>
                  <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                    {resolveSubscriptionDate(
                      organizationSubscription?.start_datum,
                      subscriptionPlan,
                    )}
                  </p>
                </div>
                <div>
                  <p className="mb-1 font-bold text-gray-800">Einddatum</p>
                  <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                    {resolveSubscriptionDate(
                      organizationSubscription?.eind_datum,
                      subscriptionPlan,
                    )}
                  </p>
                </div>
              </div>

              {subscriptionPlan && (
                <div className="mt-8">
                  <SectionTitle title="Plan details" />
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <div>
                      <p className="mb-1 font-bold text-gray-800">Maximum organisatoren</p>
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {subscriptionPlan.organisatoren === -1
                          ? 'Onbeperkt'
                          : subscriptionPlan.organisatoren}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">Maximum actieve reizen</p>
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {subscriptionPlan.actieve_reizen === -1
                          ? 'Onbeperkt'
                          : subscriptionPlan.actieve_reizen}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">E-mail support</p>
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {subscriptionPlan.email_support}
                      </p>
                    </div>
                    <div>
                      <p className="mb-1 font-bold text-gray-800">24/7 support</p>
                      <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                        {subscriptionPlan.support_24_7 ? 'Ja' : 'Nee'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Stripe Connect Section */}
              <div className="mt-8 border-t border-gray-200 pt-8">
                <SectionTitle title="Stripe Connect" />

                {stripeAuthorizing && (
                  <div className="flex items-center gap-3 rounded-lg bg-blue-50 p-4">
                    <div className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"></div>
                    <p className="text-blue-700">Stripe account wordt gekoppeld...</p>
                  </div>
                )}
                {!stripeAuthorizing && organisatie?.stripe_account_id && (
                  <div className="flex items-center gap-3 rounded-lg bg-green-50 p-4">
                    <svg
                      className="h-6 w-6 text-green-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <p className="font-medium text-green-700">
                      Stripe Gekoppeld (Klaar voor boeking)
                    </p>
                  </div>
                )}
                {!stripeAuthorizing && !organisatie?.stripe_account_id && (
                  <div className="flex items-center gap-4">
                    <p className="text-gray-600">
                      Koppel uw Stripe account om betalingen te kunnen ontvangen.
                    </p>
                    <button
                      type="button"
                      onClick={handleConnectStripe}
                      disabled={stripeConnecting}
                      className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {stripeConnecting ? 'Verbinden...' : 'Koppel met Stripe'}
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-6">
                <div className="text-base text-yellow-400">
                  Wil je het huidige plan wijzigen? Neem contact op met jouw accountmanager.
                </div>
              </div>
            </div>

            {/* Organisatoren */}
            <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <SectionTitle title="Organisatoren" />
                  {organisatorLimit && (
                    <p className="mt-1 text-sm text-gray-600">
                      {organisatorLimit.max === -1
                        ? `Actieve organisatoren: ${organisatorLimit.current} (onbeperkt)`
                        : `Actieve organisatoren: ${organisatorLimit.current}/${organisatorLimit.max}`}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddOrganisator(!showAddOrganisator)}
                  disabled={isAtOrganisatorLimit}
                  className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Toevoegen
                </button>
              </div>

              {showAddOrganisator && (
                <div className="mb-6 rounded-lg bg-gray-50 p-4">
                  <h3 className="text-md mb-4 font-medium text-gray-800">
                    Nieuwe organisator toevoegen
                  </h3>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      placeholder="Voornaam"
                      value={newOrganisatorData.voornaam}
                      onChange={(e) => handleNewOrganisatorInputChange('voornaam', e.target.value)}
                      className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Achternaam"
                      value={newOrganisatorData.achternaam}
                      onChange={(e) =>
                        handleNewOrganisatorInputChange('achternaam', e.target.value)
                      }
                      className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                    <input
                      type="email"
                      placeholder="E-mail"
                      value={newOrganisatorData.email}
                      onChange={(e) => handleNewOrganisatorInputChange('email', e.target.value)}
                      className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                    <input
                      type="tel"
                      placeholder="Mobiel"
                      value={newOrganisatorData.mobiel}
                      onChange={(e) => handleNewOrganisatorInputChange('mobiel', e.target.value)}
                      className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    />
                    <select
                      value={newOrganisatorData.status}
                      onChange={(e) => handleNewOrganisatorInputChange('status', e.target.value)}
                      aria-label="Status organisator"
                      className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
                    >
                      <option value="actief">Actief</option>
                      <option value="inactief">Inactief</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>
                  <div className="mt-4 flex justify-end space-x-2">
                    <button
                      type="button"
                      onClick={() => setShowAddOrganisator(false)}
                      className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
                    >
                      Annuleren
                    </button>
                    <button
                      type="button"
                      onClick={handleAddOrganisator}
                      disabled={
                        addingOrganisator ||
                        !newOrganisatorData.voornaam ||
                        !newOrganisatorData.achternaam ||
                        !newOrganisatorData.email
                      }
                      className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {addingOrganisator ? 'Toevoegen...' : 'Toevoegen'}
                    </button>
                  </div>
                </div>
              )}

              {pageError && (
                <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
                  <div className="text-red-700">{pageError}</div>
                </div>
              )}

              {organisatoren.length > 0 ? (
                <DashboardTable
                  columns={organisatoren_columns}
                  data={organisatoren}
                  onRowClick={(organisator) => handleEditOrganisator(organisator.id)}
                />
              ) : (
                <div className="py-8 text-center text-gray-500">Geen organisatoren gevonden</div>
              )}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

export default function MijnOrganisatiePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50">
          <OrganisatorHeader currentPage="mijn-organisatie" />
          <PageContainer>
            <div className="animate-pulse">
              <div className="mb-6 h-8 w-48 rounded bg-gray-200"></div>
              <div className="rounded-lg bg-white p-6 shadow">
                <div className="h-64 rounded bg-gray-200"></div>
              </div>
            </div>
          </PageContainer>
        </div>
      }
    >
      <MijnOrganisatiePageContent />
    </Suspense>
  );
}
