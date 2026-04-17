'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { updateLastLogin } from '@/lib/authUtils';
import { userService } from '@/lib/database';
import { setCurrentOrganisatieId } from '@/lib/storage/organisation-storage';
import { setCurrentRole } from '@/lib/storage/role-storage';
import { supabase } from '@/lib/supabase/client';
import Logo from '@/components/layout/Logo';
import OrganisationSelectModal from '@/components/modals/OrganisationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import type { UserOrganisation } from '@/lib/types';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showOrganisationModal, setShowOrganisationModal] = useState(false);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [selectedOrganisatieId, setSelectedOrganisatieId] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      console.log('Attempting login for:', email);

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      console.log('Login response:', { data, error });

      if (error) {
        console.error('Login error:', error);
        setError('Ongeldig e-mailadres of wachtwoord. Probeer het opnieuw.');
      } else if (data.user) {
        console.log('Login successful, user:', data.user);

        // App-only users (guide, pilgrim) may not use the web app
        const { data: userRows } = await supabase
          .from('users')
          .select('role')
          .eq('auth_user_id', data.user.id);
        const rolesSet = new Set<string>();
        if (userRows) {
          for (const row of userRows) {
            const role = row?.role;
            if (role != null) {
              if (Array.isArray(role)) {
                role.forEach((r) => rolesSet.add(r));
              } else {
                rolesSet.add(role);
              }
            }
          }
        }
        const hasWebAccess = rolesSet.has('admin') || rolesSet.has('organisator');
        if (!hasWebAccess) {
          await supabase.auth.signOut();
          setError(
            'U kunt niet inloggen in de web-applicatie. Log in via de mobiele app om toegang te krijgen tot uw account.',
          );
          setLoading(false);
          return;
        }

        // Set organisatie_id in Supabase session for RLS (non-blocking)
        // Use Promise.race with timeout to prevent blocking login flow
        Promise.race([
          supabase.rpc('set_current_organisatie').then(({ error: rpcError }) => {
            if (rpcError) {
              console.error('Error setting current organisatie:', rpcError);
            } else {
              console.log('Current organisatie set successfully.');
            }
          }),
          new Promise((resolve) => setTimeout(resolve, 2000)), // 2 second timeout
        ]).catch((rpcException) => {
          console.error('RPC execution failed or timed out:', rpcException);
        });

        // Check if user has multiple organisations
        try {
          const organisations = await userService.getUserOrganisations(data.user.id);
          console.log('User organisations:', organisations);

          if (organisations.length === 0) {
            // User has no organisations (might be admin or orphaned)
            // Try to get user with getById (for admins or single org users)
            try {
              const dbUser = await userService.getById(data.user.id);

              if (!dbUser) {
                console.error('User not found in database for auth_user_id:', data.user.id);
                setError(
                  'Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.',
                );
                await supabase.auth.signOut();
                return;
              }

              if (dbUser.status !== 'actief') {
                console.error('User is not active:', dbUser.status);
                setError('Uw account is niet actief. Neem contact op met de beheerder.');
                await supabase.auth.signOut();
                return;
              }

              // Update last_login timestamp
              await updateLastLogin();

              console.log('Redirecting to dashboard...');
              router.push('/dashboard');
              return;
            } catch (getByIdError: any) {
              // If getById fails with "multiple rows" error, user has multiple orgs
              if (
                getByIdError.message?.includes('multiple') ||
                getByIdError.message?.includes('JSON object requested')
              ) {
                // This will be handled below
              } else {
                throw getByIdError;
              }
            }
          }

          // User has multiple organisations - show selection modal
          if (organisations.length > 1) {
            console.log('User has multiple organisations, showing selection modal');
            setAuthUserId(data.user.id);
            setUserOrganisations(organisations);
            setShowOrganisationModal(true);
            setLoading(false);
            return;
          }

          // User has exactly one organisation
          if (organisations.length === 1) {
            const organisatie = organisations[0];
            setCurrentOrganisatieId(organisatie.organisatie_id);

            const dbUser = await userService.getUserByAuthIdAndOrganisatie(
              data.user.id,
              organisatie.organisatie_id,
            );

            if (!dbUser) {
              console.error('User not found for auth_user_id and organisatie_id:', {
                authUserId: data.user.id,
                organisatieId: organisatie.organisatie_id,
              });
              setError('Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.');
              await supabase.auth.signOut();
              return;
            }

            if (dbUser.status !== 'actief') {
              console.error('User is not active:', dbUser.status);
              setError('Uw account is niet actief. Neem contact op met de beheerder.');
              await supabase.auth.signOut();
              return;
            }

            // Check if user has multiple roles (exclude admin)
            const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
            const nonAdminRoles = roles.filter((r) => r !== 'admin');

            if (nonAdminRoles.length > 1) {
              // User has multiple roles, show role selection modal
              setAuthUserId(data.user.id);
              setSelectedOrganisatieId(organisatie.organisatie_id);
              setUserRoles(nonAdminRoles);
              setShowRoleModal(true);
              setLoading(false);
              return;
            }

            // User has single role (or only admin), proceed with login
            // If only admin role, use that. Otherwise use the single non-admin role
            const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
            if (roleToUse) {
              setCurrentRole(roleToUse);
            }

            // Update last_login timestamp
            await updateLastLogin();

            console.log('Redirecting to dashboard...');
            router.push('/dashboard');
            return;
          }
        } catch (dbError) {
          console.error('Error checking user status:', dbError);
          console.error('Error details:', {
            message: dbError instanceof Error ? dbError.message : 'Unknown error',
            stack: dbError instanceof Error ? dbError.stack : undefined,
            error: dbError,
          });
          setError('Er is een fout opgetreden bij het controleren van uw account status.');
          // Sign out the user since we can't verify their status
          await supabase.auth.signOut();
        }
      }
    } catch (err) {
      console.error('Login exception:', err);
      setError('Er is een fout opgetreden. Probeer het opnieuw.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-6">
          {error && (
            <div className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
              {error}
            </div>
          )}

          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mailadres"
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Wachtwoord"
              required
              className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Inloggen...' : 'Inloggen'}
          </button>

          <div className="text-center">
            <Link
              href="/forgot-password"
              className="text-lg-custom text-gray-500 transition-colors hover:text-gray-700"
            >
              Wachtwoord vergeten?
            </Link>
          </div>
        </form>
      </div>

      <OrganisationSelectModal
        isOpen={showOrganisationModal}
        organisations={userOrganisations}
        onSelect={async (organisatieId) => {
          if (!authUserId) {
            return;
          }

          setShowOrganisationModal(false);
          setLoading(true);

          try {
            // Save selected organisation
            setCurrentOrganisatieId(organisatieId);

            // Get user data for selected organisation
            const dbUser = await userService.getUserByAuthIdAndOrganisatie(
              authUserId,
              organisatieId,
            );

            if (!dbUser) {
              console.error('User not found for auth_user_id and organisatie_id:', {
                authUserId,
                organisatieId,
              });
              setError('Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.');
              await supabase.auth.signOut();
              return;
            }

            if (dbUser.status !== 'actief') {
              console.error('User is not active:', dbUser.status);
              setError('Uw account is niet actief. Neem contact op met de beheerder.');
              await supabase.auth.signOut();
              return;
            }

            // Check if user has multiple roles (exclude admin)
            const roles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
            const nonAdminRoles = roles.filter((r) => r !== 'admin');

            if (nonAdminRoles.length > 1) {
              // User has multiple roles, show role selection modal
              setSelectedOrganisatieId(organisatieId);
              setUserRoles(nonAdminRoles);
              setShowRoleModal(true);
              setLoading(false);
              return;
            }

            // User has single role (or only admin), proceed with login
            // If only admin role, use that. Otherwise use the single non-admin role
            const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0];
            if (roleToUse) {
              setCurrentRole(roleToUse);
            }

            // Update last_login timestamp
            await updateLastLogin();

            console.log('Redirecting to dashboard...');
            router.push('/dashboard');
          } catch (error) {
            console.error('Error after organisation selection:', error);
            setError('Er is een fout opgetreden. Probeer het opnieuw.');
            // Don't sign out - let user try again or select different organisation
            setShowOrganisationModal(true);
          } finally {
            setLoading(false);
          }
        }}
        onClose={() => {
          setShowOrganisationModal(false);
          // Sign out user if they cancel organisation selection
          supabase.auth.signOut();
        }}
      />

      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={async (role) => {
          if (!authUserId || !selectedOrganisatieId) {
            return;
          }

          setShowRoleModal(false);
          setLoading(true);

          try {
            // Save selected role
            setCurrentRole(role);

            // Update last_login timestamp
            await updateLastLogin();

            console.log('Redirecting to dashboard with role:', role);
            router.push('/dashboard');
          } catch (error) {
            console.error('Error after role selection:', error);
            setError('Er is een fout opgetreden. Probeer het opnieuw.');
            // Don't sign out - let user try again or select different role
            setShowRoleModal(true);
          } finally {
            setLoading(false);
          }
        }}
        onClose={() => {
          setShowRoleModal(false);
          // Go back to organisation selection if applicable, otherwise sign out
          if (userOrganisations.length > 1) {
            setShowOrganisationModal(true);
          } else {
            supabase.auth.signOut();
          }
        }}
      />
    </div>
  );
}
