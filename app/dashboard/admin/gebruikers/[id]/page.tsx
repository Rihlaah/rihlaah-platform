'use client';

import { useEffect,useState } from 'react';
import { useParams,useRouter } from 'next/navigation';

import { userService } from '@/lib/database';
import { hasRole } from '@/lib/helpers/role-utils';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import DataField from '@/components/forms/DataField';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';

import type { UserWithOrganisatie } from '@/lib/types';

export default function GebruikerProfielPage() {
  const router = useRouter();
  const params = useParams();
  const userId = params.id as string;

  const [user, setUser] = useState<UserWithOrganisatie | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [groupName, setGroupName] = useState<string | null>(null);
  const [guideName, setGuideName] = useState<string | null>(null);
  const [guideTrips, setGuideTrips] = useState<string[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formData, setFormData] = useState({
    voornaam: '',
    achternaam: '',
    email: '',
    status: 'actief' as 'actief' | 'inactief' | 'pending',
  });

  useEffect(() => {
    const loadUser = async () => {
      if (!userId) {return;}

      try {
        setLoading(true);
        const data = await userService.getByDatabaseId(userId);
        setUser(data);
        setFormData({
          voornaam: data.voornaam || '',
          achternaam: data.achternaam || '',
          email: data.email,
          status: data.status,
        });

        // If this is a pilgrim, get their group and guide info via API route
        if (hasRole(data.role, 'pilgrim')) {
          try {
            const response = await fetch(`/api/users/${userId}/group-guide`);
            if (response.ok) {
              const result = await response.json();
              setGroupName(result.groupName || null);
              setGuideName(result.guideName || null);
            }
          } catch (error) {
            console.error('Error fetching group and guide info:', error);
          }
        }

        // If this is a guide, get their active trips with groups via API route
        if (hasRole(data.role, 'guide')) {
          try {
            const response = await fetch(`/api/users/${userId}/guide-trips`);
            if (response.ok) {
              const result = await response.json();
              setGuideTrips(result.trips || []);
            }
          } catch (error) {
            console.error('Error fetching guide trips:', error);
          }
        }
      } catch (error) {
        console.error('Error loading user:', error);
        setError('Er is een fout opgetreden bij het laden van de gebruiker.');
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, [userId]);

  const handleSave = async () => {
    if (!user) {return;}

    try {
      setSaving(true);
      setError(null);

      // Get access token for authorization
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Use API route which handles updates for all user roles (pilgrims, guides, organisatoren, admins)
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update user');
      }

      const result = await response.json();

      // Show warning if some updates failed (non-blocking)
      if (result.warning) {
        console.warn('[Admin User Update] Warning:', result.warning);
        // Optionally show a non-blocking warning to the user
      }

      // Reload user data
      const updatedUser = await userService.getByDatabaseId(userId);
      setUser(updatedUser);
      setEditing(false);
    } catch (error) {
      console.error('Error saving user:', error);
      setError(
        error instanceof Error
          ? error.message
          : 'Er is een fout opgetreden bij het opslaan van de gebruiker.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (user) {
      setFormData({
        voornaam: user.voornaam || '',
        achternaam: user.achternaam || '',
        email: user.email,
        status: user.status,
      });
    }
    setEditing(false);
  };

  const handleDeleteClick = () => {
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!user) {return;}

    setShowDeleteModal(false);
    setDeleting(true);
    setError(null);

    try {
      // Call API route to delete user (uses Supabase admin client)
      // For admin users, the API will check if there are other admins
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete user');
      }

      const result = await response.json();
      console.log('User deleted successfully:', result);

      // Show warning if auth user could not be deleted
      if (result.warning) {
        console.warn('Warning during deletion:', result.details);
        setError(
          `Gebruiker verwijderd, maar auth user kon niet worden verwijderd: ${result.details}`,
        );
        setDeleting(false);
        return;
      }

      router.push('/dashboard/admin/gebruikers');
    } catch (error) {
      console.error('Error deleting user:', error);
      setError(
        `Er is een fout opgetreden bij het verwijderen van de gebruiker: ${error instanceof Error ? error.message : 'Onbekende fout'}`,
      );
      setDeleting(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getRoleDisplayName = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Admin';
      case 'organisator':
        return 'Organisator';
      case 'guide':
        return 'Begeleider';
      case 'pilgrim':
        return 'Pelgrim';
      default:
        return role;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'actief':
        return 'bg-green-100 text-green-800';
      case 'inactief':
        return 'bg-red-100 text-red-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="gebruiker-profiel" />

        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-8 h-8 w-48 rounded bg-gray-200"></div>
            <div className="space-y-8">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                  <div className="mb-4 h-6 w-32 rounded bg-gray-200"></div>
                  <div className="space-y-3">
                    <div className="h-4 w-full rounded bg-gray-200"></div>
                    <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                    <div className="h-4 w-1/2 rounded bg-gray-200"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-900">Gebruiker niet gevonden</h1>
          <button
            onClick={() => router.push('/dashboard/admin/gebruikers')}
            className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Terug naar gebruikers
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruiker-profiel" />

      <PageContainer>
        <PageTitle title="Gebruikerprofiel" />

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-8">
          {/* Persoonsgegevens */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center justify-between">
              <SectionTitle title="Persoonsgegevens" className="mb-0" />
              {!editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="text-sm font-medium text-yellow-400 hover:text-yellow-600"
                >
                  Bewerken
                </button>
              )}
            </div>

            {editing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">Voornaam</label>
                    <input
                      type="text"
                      value={formData.voornaam}
                      onChange={(e) => setFormData({ ...formData, voornaam: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Achternaam
                    </label>
                    <input
                      type="text"
                      value={formData.achternaam}
                      onChange={(e) => setFormData({ ...formData, achternaam: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    E-mail adres
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        status: e.target.value as 'actief' | 'inactief' | 'pending',
                      })
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <div className="flex space-x-3">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                  <button
                    onClick={handleCancel}
                    className="rounded-lg bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
                  >
                    Annuleren
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <DataField label="Voornaam" value={user.voornaam || '-'} />
                  <DataField label="Achternaam" value={user.achternaam || '-'} />
                </div>
                <DataField label="E-mail adres" value={user.email} />
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-500">Status</label>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(user.status)}`}
                  >
                    {user.status}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Systeemgegevens */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <SectionTitle title="Systeemgegevens" />
            <div className="space-y-4">
              <DataField label="Aanmaakdatum" value={formatDate(user.created_at)} />
              <DataField
                label="Aangemaakt door"
                value={
                  user.created_by_user
                    ? hasRole((user.created_by_user as any).role, 'admin')
                      ? 'Systeem admin'
                      : (() => {
                          const name =
                            `${user.created_by_user.voornaam || ''} ${user.created_by_user.achternaam || ''}`.trim();
                          return name || 'Onbekend';
                        })()
                    : user.created_by
                      ? 'Systeem' // created_by is set but join failed or user deleted
                      : 'Systeem' // created_by is null - system created
                }
              />
              <DataField
                label="Laatste activiteit"
                value={user.last_login ? formatDate(user.last_login) : 'Nog nooit ingelogd'}
              />
            </div>
          </div>

          {/* Organisatiegegevens - Only show for organisators */}
          {hasRole(user.role, 'organisator') && (
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
              <SectionTitle title="Organisatiegegevens" />
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-500">
                    Organisatie
                  </label>
                  {user.organisatie?.bedrijfsnaam ? (
                    <button
                      onClick={() =>
                        router.push(`/dashboard/admin/organisaties/${user.organisatie?.id}`)
                      }
                      className="font-medium text-yellow-400 transition-colors hover:text-yellow-600"
                    >
                      {user.organisatie.bedrijfsnaam}
                    </button>
                  ) : (
                    <p className="text-gray-900">Nog niet gekoppeld</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reisgegevens - Only show for non-admin, non-organisator users */}
          {!hasRole(user.role, 'admin') && !hasRole(user.role, 'organisator') && (
            <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
              <SectionTitle title="Reisgegevens" />
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-500">Reisbureau</label>
                  <p className="text-gray-900">
                    {user.organisatie?.bedrijfsnaam || 'Nog niet gekoppeld'}
                  </p>
                </div>

                {/* For guides: show active trips with groups */}
                {hasRole(user.role, 'guide') ? (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-500">Reizen</label>
                    {guideTrips.length > 0 ? (
                      <ul className="space-y-1">
                        {guideTrips.map((trip, index) => (
                          <li key={index} className="text-gray-900">
                            {trip}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-gray-900">Geen actieve reizen</p>
                    )}
                  </div>
                ) : (
                  <>
                    {/* For pilgrims: show group and guide */}
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-500">Groep</label>
                      <p className="text-gray-900">{groupName || 'Nog niet gekoppeld'}</p>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-500">
                        Begeleider
                      </label>
                      <p className="text-gray-900">{guideName || 'Nog niet toegekend'}</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Acties */}
          <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
            <SectionTitle title="Acties" />
            <div className="flex flex-wrap gap-3">
              <button className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500">
                Uitnodiging versturen
              </button>
              <button className="rounded-lg bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500">
                Wachtwoord resetten
              </button>
              <button
                onClick={handleDeleteClick}
                disabled={deleting}
                className="rounded-lg bg-red-500 px-4 py-2 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
              >
                {deleting ? 'Verwijderen...' : 'Verwijder'}
              </button>
            </div>
          </div>
        </div>

        <ConfirmationModal
          isOpen={showDeleteModal}
          title="Gebruiker Verwijderen"
          message={
            hasRole(user.role, 'admin')
              ? "Weet je zeker dat je deze admin wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
              : "Weet je zeker dat je deze gebruiker wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
          }
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          requireTextInput={true}
          confirmationText="verwijder"
          onConfirm={handleDeleteConfirm}
          onCancel={() => setShowDeleteModal(false)}
          isLoading={deleting}
        />
      </PageContainer>
    </div>
  );
}
