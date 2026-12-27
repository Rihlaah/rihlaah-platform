'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { supabase } from '@/lib/supabase/client';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

interface MailLogEntry {
  id: string;
  subject: string;
  created_at: string;
  booking_number: string | null;
}

interface MailLogSectionProps {
  email: string;
  organizationId: string;
}

const MAIL_LOG_COLUMNS = ['subject', 'date', 'time'] as const;

function MailLogTableHeader() {
  const translate = useTranslations('pilgrims.mailLog.columns');
  return (
    <thead className="bg-gray-50">
      <tr>
        {MAIL_LOG_COLUMNS.map((column) => (
          <th
            key={column}
            scope="col"
            className="px-6 py-3 text-start text-base font-medium tracking-wider text-gray-500 uppercase"
          >
            {translate(column)}
          </th>
        ))}
      </tr>
    </thead>
  );
}

function MailLogTable({ mailLogs }: { mailLogs: MailLogEntry[] }) {
  const translate = useTranslations('pilgrims.mailLog');
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <MailLogTableHeader />
        <tbody className="divide-y divide-gray-200 bg-white">
          {mailLogs.length === 0 ? (
            <tr>
              <td colSpan={3} className="px-6 py-4 text-center whitespace-nowrap text-gray-500">
                {translate('empty')}
              </td>
            </tr>
          ) : (
            mailLogs.map((log) => (
              <tr key={log.id}>
                <td className="px-6 py-4 whitespace-nowrap text-gray-900" data-ph-mask>
                  {log.subject}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                  <LocalDateTime value={log.created_at} format="date" />
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-gray-900">
                  <LocalDateTime value={log.created_at} format="time" />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function MailLogSection({ email, organizationId }: MailLogSectionProps) {
  const translate = useTranslations('pilgrims.mailLog');
  const translateCommon = useTranslations('common');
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
          target_organization_id: organizationId,
        });

        if (rpcError) {
          setError(translate('loadFailed'));
          return;
        }

        setMailLogs(data || []);
      } catch {
        setError(translate('loadError'));
      } finally {
        setLoading(false);
      }
    };

    if (email && organizationId) {
      fetchMailLogs();
    }
  }, [email, organizationId, translate]);

  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <h2 className="mb-4 text-xl font-semibold text-gray-800">{translate('title')}</h2>

      {loading && (
        <div className="py-8 text-center">
          <div className="inline-block h-6 w-6 animate-spin rounded-full border-b-2 border-yellow-400"></div>
          <p className="mt-2 text-gray-500">{translateCommon('status.loading')}</p>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {!loading && !error && <MailLogTable mailLogs={mailLogs} />}
    </div>
  );
}
