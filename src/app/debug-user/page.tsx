'use client';

import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase/client';

import type { User } from '@supabase/supabase-js';

export default function DebugUserPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    getUser();
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-800">Niet ingelogd</h1>
          <p className="text-gray-600">Log eerst in om je user ID te zien.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="mx-4 w-full max-w-2xl rounded-lg bg-white p-8 shadow-lg">
        <h1 className="mb-6 text-2xl font-bold text-gray-800">Je User ID</h1>

        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              User ID (auth_user_id):
            </label>
            <div className="rounded-md bg-gray-100 p-3 font-mono text-sm break-all">{user.id}</div>
            <button
              onClick={() => navigator.clipboard.writeText(user.id)}
              className="mt-2 text-sm text-yellow-600 hover:text-yellow-700"
            >
              📋 Kopieer naar klembord
            </button>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">Email:</label>
            <div className="rounded-md bg-gray-100 p-3">{user.email}</div>
          </div>
        </div>

        <div className="mt-8 rounded-md border border-yellow-200 bg-yellow-50 p-4">
          <h3 className="mb-2 font-medium text-yellow-800">Volgende stap:</h3>
          <p className="mb-2 text-sm text-yellow-700">
            Kopieer de User ID hierboven en gebruik deze in je SQL query:
          </p>
          <div className="rounded bg-gray-100 p-2 font-mono text-xs">
            INSERT INTO public.users (auth_user_id, email, role) <br />
            VALUES (&apos;{'{user.id}'}&apos;, &apos;{'{user.email}'}&apos;, &apos;admin&apos;);
          </div>
        </div>

        <div className="mt-4">
          <button
            onClick={() => (window.location.href = '/dashboard/admin')}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Terug naar Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
