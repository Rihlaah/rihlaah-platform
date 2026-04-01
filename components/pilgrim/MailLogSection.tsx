'use client';

import { useEffect,useState } from 'react';

import { supabase } from '@/lib/supabase/client';

interface MailLogEntry {
  id: string;
  subject: string;
  created_at: string;
  booking_number: string | null;
}

interface MailLogSectionProps {
  email: string;
  organisationId: string;
}

export default function MailLogSection({ email, organisationId }: MailLogSectionProps) {
  const [mailLogs, setMailLogs] = useState<MailLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMailLogs = async () => {
      try {
        setLoading(true);
        setError(null);

        const { data, error: rpcError } = await supabase.rpc('get_pilgrim_mail_logs', {
          target_email: email,
          target_organisation_id: organisationId,
        });

        if (rpcError) {
          console.error('[MailLogSection] Error fetching mail logs:', rpcError);
          setError('Kon mail logs niet ophalen');
          return;
        }

        setMailLogs(data || []);
      } catch (err: any) {
        console.error('[MailLogSection] Unexpected error:', err);
        setError('Er is een fout opgetreden bij het ophalen van mail logs');
      } finally {
        setLoading(false);
      }
    };

    if (email && organisationId) {
      fetchMailLogs();
    }
  }, [email, organisationId]);

  // Format date to DD-MM-YYYY
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  };

  // Format time to HH:MM
  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">Mail log</h2>

      {loading && (
        <div className="py-8 text-center">
          <div className="inline-block h-6 w-6 animate-spin rounded-full border-b-2 border-yellow-400"></div>
          <p className="mt-2 text-gray-500">Laden...</p>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {!loading && !error && (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                >
                  Onderwerp
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                >
                  Datum
                </th>
                <th
                  scope="col"
                  className="px-6 py-3 text-left text-base font-medium tracking-wider text-gray-500 uppercase"
                >
                  Tijd
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {mailLogs.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                    Geen e-mails gevonden voor deze pelgrim.
                  </td>
                </tr>
              ) : (
                mailLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">{log.subject}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {formatDate(log.created_at)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                      {formatTime(log.created_at)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
