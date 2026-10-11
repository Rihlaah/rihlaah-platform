'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import Logo from '@/components/layout/Logo';
import OrganizationSelectModal from '@/components/modals/OrganizationSelectModal';
import RoleSelectModal from '@/components/modals/RoleSelectModal';

import { INITIAL_LOGIN_STATE } from './loginTypes';
import { parsePlatformAccessDenial, PlatformAccessNotice } from './PlatformAccessNotice';
import { useLoginHandlers } from './useLoginHandlers';

import type { LoginState } from './loginTypes';

interface LoginFormViewProps {
  state: LoginState;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (event: React.FormEvent) => Promise<void>;
}

function LoginMessages({ state }: { state: LoginState }) {
  return (
    <>
      {state.platformAccessDenial && <PlatformAccessNotice reason={state.platformAccessDenial} />}
      {state.error && (
        <div className="text-lg-custom rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-600">
          {state.error}
        </div>
      )}
    </>
  );
}

function LoginFormView({ state, onEmailChange, onPasswordChange, onSubmit }: LoginFormViewProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md">
        <div className="mb-12 text-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <form onSubmit={onSubmit} className="space-y-6">
          <LoginMessages state={state} />
          <input
            type="email"
            value={state.email}
            onChange={(event) => onEmailChange(event.target.value)}
            placeholder="E-mailadres"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
          <input
            type="password"
            value={state.password}
            onChange={(event) => onPasswordChange(event.target.value)}
            placeholder="Wachtwoord"
            required
            className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={state.loading}
            className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            {state.loading ? 'Inloggen...' : 'Inloggen'}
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
    </div>
  );
}

export default function LoginPage() {
  const [state, setState] = useState(INITIAL_LOGIN_STATE);
  const handlers = useLoginHandlers(state, setState);

  // The middleware signs a blocked account out and lands it on
  // /login?error=<reason>; explain why.
  useEffect(() => {
    const platformAccessDenial = parsePlatformAccessDenial(window.location.search);
    if (platformAccessDenial) {
      setState((prev) => ({ ...prev, platformAccessDenial }));
    }
  }, []);

  return (
    <>
      <LoginFormView
        state={state}
        onEmailChange={(value) => setState((prev) => ({ ...prev, email: value }))}
        onPasswordChange={(value) => setState((prev) => ({ ...prev, password: value }))}
        onSubmit={handlers.handleLogin}
      />
      <OrganizationSelectModal
        isOpen={state.showOrganizationModal}
        organizations={state.userOrganizations}
        onSelect={handlers.handleOrganizationSelect}
        onClose={handlers.handleOrganizationClose}
      />
      <RoleSelectModal
        isOpen={state.showRoleModal}
        roles={state.userRoles}
        onSelect={handlers.handleRoleSelect}
        onClose={handlers.handleRoleClose}
      />
    </>
  );
}
