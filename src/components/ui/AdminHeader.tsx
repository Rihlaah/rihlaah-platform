'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { supabase } from '@/lib/supabase/client';

import Logo from './Logo';

type AdminPage =
  | 'dashboard'
  | 'finance'
  | 'organisaties'
  | 'gebruikers'
  | 'abonnementen'
  | 'berichten'
  | 'organisatie-profiel'
  | 'nieuwe-organisatie'
  | 'gebruiker-profiel'
  | 'organisator-profiel'
  | 'plan-profiel'
  | 'abonnement-profiel';

interface AdminHeaderProps {
  currentPage?: AdminPage;
}

const BEHEER_PAGES: AdminPage[] = ['abonnementen', 'plan-profiel', 'abonnement-profiel'];

function isBeheerActive(currentPage: AdminPage) {
  return BEHEER_PAGES.includes(currentPage);
}

function getNavLinkClass(currentPage: AdminPage, page: string) {
  const baseClass =
    'text-base font-medium text-gray-700 hover:text-gray-900 transition-colors px-3 py-2 rounded-md';

  const isActive = currentPage === page || (page === 'beheer' && isBeheerActive(currentPage));

  if (isActive) {
    return `${baseClass} text-yellow-600 bg-yellow-50`;
  }

  return baseClass;
}

function AdminNavLinks({
  currentPage,
  activeDropdown,
  onToggleDropdown,
  onCloseDropdown,
}: {
  currentPage: AdminPage;
  activeDropdown: string | null;
  onToggleDropdown: (name: string) => void;
  onCloseDropdown: () => void;
}) {
  return (
    <nav className="hidden items-center gap-1 md:flex">
      <Link href="/dashboard/admin" className={getNavLinkClass(currentPage, 'dashboard')}>
        Dashboard
      </Link>
      <Link href="/dashboard/admin/finance" className={getNavLinkClass(currentPage, 'finance')}>
        Finance
      </Link>
      <Link
        href="/dashboard/admin/organisaties"
        className={getNavLinkClass(currentPage, 'organisaties')}
      >
        Organisaties
      </Link>
      <Link
        href="/dashboard/admin/gebruikers"
        className={getNavLinkClass(currentPage, 'gebruikers')}
      >
        Gebruikers
      </Link>

      {/* Beheer Dropdown */}
      <div className="relative">
        <button
          type="button"
          onClick={() => onToggleDropdown('beheer')}
          className={`${getNavLinkClass(currentPage, 'beheer')} flex items-center gap-1.5`}
        >
          <span>Beheer</span>
          <svg
            className={`h-4 w-4 transition-transform ${activeDropdown === 'beheer' ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {activeDropdown === 'beheer' && (
          <div className="ring-opacity-5 absolute top-full left-0 z-50 mt-2 w-64 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
            <Link
              href="/dashboard/admin/abonnementen"
              className={`flex items-center gap-3 p-3 transition-colors ${
                isBeheerActive(currentPage)
                  ? 'bg-yellow-50 text-yellow-700'
                  : 'text-gray-700 hover:bg-gray-50'
              } mx-2 rounded-lg`}
              onClick={onCloseDropdown}
            >
              <svg
                className="h-5 w-5 shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                />
              </svg>
              <span className="text-base font-medium">Abonnementen</span>
            </Link>
          </div>
        )}
      </div>

      <Link href="#" className={getNavLinkClass(currentPage, 'berichten')}>
        Berichten
      </Link>
    </nav>
  );
}

function AdminUserMenu({
  activeDropdown,
  onToggleDropdown,
  onCloseDropdown,
  onSignOut,
}: {
  activeDropdown: string | null;
  onToggleDropdown: (name: string) => void;
  onCloseDropdown: () => void;
  onSignOut: () => void;
}) {
  const router = useRouter();

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onToggleDropdown('user')}
        className="flex h-10 w-10 items-center justify-center rounded-full bg-yellow-400 transition-colors hover:bg-yellow-500"
      >
        <svg className="h-5 w-5 text-gray-700" fill="currentColor" viewBox="0 0 20 20">
          <path
            fillRule="evenodd"
            d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
            clipRule="evenodd"
          />
        </svg>
      </button>

      {activeDropdown === 'user' && (
        <div className="ring-opacity-5 absolute right-0 z-50 mt-2 w-56 rounded-xl bg-white py-2 shadow-xl ring-1 ring-black">
          <button
            type="button"
            onClick={() => {
              onCloseDropdown();
              router.push('/dashboard/admin/profiel');
            }}
            className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-gray-700 transition-colors hover:bg-gray-50"
          >
            <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
            <span>Profiel</span>
          </button>
          <div className="my-2 border-t border-gray-100"></div>
          <button
            type="button"
            onClick={() => {
              onCloseDropdown();
              onSignOut();
            }}
            className="mx-2 flex w-[calc(100%-1rem)] items-center gap-3 rounded-lg p-3 text-base font-medium text-red-600 transition-colors hover:bg-red-50"
          >
            <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
            <span>Uitloggen</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminHeader({ currentPage = 'dashboard' }: AdminHeaderProps) {
  const router = useRouter();
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.relative')) {
        setActiveDropdown(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const toggleDropdown = (name: string) => {
    setActiveDropdown(activeDropdown === name ? null : name);
  };

  const closeDropdown = () => {
    setActiveDropdown(null);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-4">
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => router.push('/dashboard/admin')}
              className="transition-opacity hover:opacity-80"
            >
              <Logo size="lg" showTagline={false} />
            </button>

            <AdminNavLinks
              currentPage={currentPage}
              activeDropdown={activeDropdown}
              onToggleDropdown={toggleDropdown}
              onCloseDropdown={closeDropdown}
            />
          </div>

          <AdminUserMenu
            activeDropdown={activeDropdown}
            onToggleDropdown={toggleDropdown}
            onCloseDropdown={closeDropdown}
            onSignOut={handleSignOut}
          />
        </div>
      </div>
    </header>
  );
}
