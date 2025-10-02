"use client"

import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabaseClient"
import type { User } from "@supabase/supabase-js"

export default function DebugUserPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setLoading(false)
    }

    getUser()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-800 mb-4">Niet ingelogd</h1>
          <p className="text-gray-600">Log eerst in om je user ID te zien.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="bg-white rounded-lg p-8 shadow-lg max-w-2xl w-full mx-4">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">Je User ID</h1>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">User ID (auth_user_id):</label>
            <div className="bg-gray-100 p-3 rounded-md font-mono text-sm break-all">
              {user.id}
            </div>
            <button
              onClick={() => navigator.clipboard.writeText(user.id)}
              className="mt-2 text-yellow-600 hover:text-yellow-700 text-sm"
            >
              📋 Kopieer naar klembord
            </button>
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Email:</label>
            <div className="bg-gray-100 p-3 rounded-md">
              {user.email}
            </div>
          </div>
        </div>

        <div className="mt-8 p-4 bg-yellow-50 border border-yellow-200 rounded-md">
          <h3 className="font-medium text-yellow-800 mb-2">Volgende stap:</h3>
          <p className="text-yellow-700 text-sm mb-2">
            Kopieer de User ID hierboven en gebruik deze in je SQL query:
          </p>
          <div className="bg-gray-100 p-2 rounded text-xs font-mono">
            INSERT INTO public.users (auth_user_id, email, role) <br/>
            VALUES ('{user.id}', '{user.email}', 'admin');
          </div>
        </div>

        <div className="mt-4">
          <button
            onClick={() => window.location.href = '/dashboard/admin'}
            className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors"
          >
            Terug naar Dashboard
          </button>
        </div>
      </div>
    </div>
  )
}
