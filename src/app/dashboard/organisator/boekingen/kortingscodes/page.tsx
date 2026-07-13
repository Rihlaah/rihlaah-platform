'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { toast } from 'sonner';

import {
  deleteDiscountCode,
  getDiscountCodes,
  upsertDiscountCode,
} from '@/lib/actions/organizer/discount-codes';
import { tripService, userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DiscountCodeModal from '@/components/DiscountCodeModal';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';

import type { DiscountCodeFormData, DiscountCodeWithTrips, Trip, User } from '@/lib/types';

interface StatusBadge {
  label: string;
  color: string;
}

function normalizeToStartOfDay(date: Date): Date {
  const normalized = new Date(date);
  normalized.setHours(0, 0, 0, 0);
  return normalized;
}

function buildStatusBadge(code: DiscountCodeWithTrips, now: Date): StatusBadge {
  const startsAt = code.starts_at ? normalizeToStartOfDay(new Date(code.starts_at)) : null;
  const expiresAt = code.expires_at ? normalizeToStartOfDay(new Date(code.expires_at)) : null;

  if (code.is_active === false) {
    return { label: 'Gedeactiveerd', color: 'bg-gray-200 text-gray-700' };
  }
  if (expiresAt && now > expiresAt) {
    return { label: 'Expired', color: 'bg-gray-100 text-gray-800' };
  }
  if (code.max_uses !== null && code.used_count >= code.max_uses) {
    return { label: 'Limiet bereikt', color: 'bg-red-100 text-red-800' };
  }
  if (startsAt && now < startsAt) {
    return { label: 'Ingepland', color: 'bg-blue-100 text-blue-800' };
  }
  return { label: 'Actief', color: 'bg-green-100 text-green-800' };
}

function formatDate(dateString: string | null): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

function formatDiscount(code: DiscountCodeWithTrips): string {
  if (code.discount_type === 'fixed') {
    const amount = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(code.value);
    const scope = code.discount_scope === 'per_pax' ? ' p.p.' : ' totaal';
    return `${amount}${scope}`;
  }
  return `${code.value}%`;
}

function calculateTotalSaved(code: DiscountCodeWithTrips): number | null {
  if (code.discount_type === 'fixed') {
    return code.used_count * code.value;
  }
  if (code.discount_type === 'percentage') {
    return code.total_discount_amount ?? null;
  }
  return null;
}

function buildColumns(
  getStatusBadge: (code: DiscountCodeWithTrips) => StatusBadge,
): Column<DiscountCodeWithTrips>[] {
  return [
    {
      header: 'Code',
      render: (code) => <span className="font-medium">{code.code}</span>,
    },
    {
      header: 'Reizen',
      render: (code) => {
        if (code.applies_to_all_trips) {
          return <span className="truncate text-gray-600">Alle reizen</span>;
        }
        if (code.trips && code.trips.length > 0) {
          return (
            <span className="truncate text-gray-600">
              {code.trips.length} {code.trips.length === 1 ? 'reis' : 'reizen'}
            </span>
          );
        }
        return <span className="truncate text-gray-400">-</span>;
      },
      className: 'max-w-[200px]',
    },
    {
      header: 'Korting',
      render: (code) => formatDiscount(code),
    },
    {
      header: 'Gebruik',
      render: (code) => (
        <>
          {code.used_count} keer gebruikt
          {code.max_uses !== null && ` / ${code.max_uses} max`}
        </>
      ),
      className: 'whitespace-normal min-w-[140px]',
    },
    {
      header: 'Bespaard',
      render: (code) => {
        const totalSaved = calculateTotalSaved(code);
        return totalSaved !== null ? (
          new Intl.NumberFormat('nl-NL', {
            style: 'currency',
            currency: 'EUR',
          }).format(totalSaved)
        ) : (
          <span className="text-gray-400">-</span>
        );
      },
    },
    {
      header: 'Status',
      render: (code) => {
        const status = getStatusBadge(code);
        return (
          <span
            className={`inline-flex rounded-full px-2 py-1 text-base font-semibold ${status.color}`}
          >
            {status.label}
          </span>
        );
      },
    },
    {
      header: 'Geldigheid',
      render: (code) => {
        if (code.starts_at || code.expires_at) {
          return (
            <span>
              {formatDate(code.starts_at)} - {formatDate(code.expires_at)}
            </span>
          );
        }
        return <span className="text-gray-400">Onbeperkt</span>;
      },
    },
  ];
}

interface EmptyCodesMessageProps {
  filteredCount: number;
  totalCount: number;
  isLoading: boolean;
  searchTerm: string;
}

function EmptyCodesMessage({
  filteredCount,
  totalCount,
  isLoading,
  searchTerm,
}: EmptyCodesMessageProps) {
  if (filteredCount > 0 || isLoading) {
    return null;
  }
  if (searchTerm.trim()) {
    return (
      <div className="py-12 text-center">
        <p className="text-base text-gray-500">
          Geen kortingscodes gevonden die beginnen met &quot;{searchTerm}&quot;
        </p>
      </div>
    );
  }
  if (totalCount === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-base text-gray-500">Geen kortingscodes gevonden</p>
      </div>
    );
  }
  return null;
}

export default function KortingscodesPage() {
  const [user, setUser] = useState<User | null>(null);
  const [discountCodes, setDiscountCodes] = useState<DiscountCodeWithTrips[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingCode, setEditingCode] = useState<DiscountCodeWithTrips | null>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter();

  const fetchData = useCallback(async () => {
    if (!user?.organization_id) {
      return;
    }

    try {
      setLoading(true);
      setPageError(null);

      // Perf: discount codes and the trip-summary list are independent.
      // Fetch them concurrently and switch trips to the lightweight summary
      // variant — the discount-code modal only needs {id, trip_name,
      // start_date} from each trip, so the full nested select previously
      // used was over-fetching ~70% of payload bytes.
      const [codesResult, tripsData] = await Promise.all([
        getDiscountCodes(user.organization_id),
        tripService.getSummaryByOrganizationId(user.organization_id),
      ]);

      if (!codesResult.success) {
        throw new Error(codesResult.error || 'Fout bij ophalen van kortingscodes');
      }
      setDiscountCodes(codesResult.data || []);
      setTrips(tripsData || []);
    } catch (err: unknown) {
      console.error('Error fetching data:', err);
      const message = err instanceof Error ? err.message : 'Er is een fout opgetreden';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }

        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }

        setUser(userData);
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };

    getUser();
  }, [router]);

  useEffect(() => {
    if (user?.organization_id) {
      fetchData();
    }
  }, [user, fetchData]);

  const handleRowClick = (code: DiscountCodeWithTrips) => {
    setEditingCode(code);
    setShowModal(true);
  };

  const handleNewCode = () => {
    setEditingCode(null);
    setShowModal(true);
  };

  const handleModalClose = () => {
    setShowModal(false);
    setEditingCode(null);
  };

  const handleSave = async (formData: DiscountCodeFormData) => {
    if (!user?.organization_id) {
      return;
    }

    try {
      setSaving(true);
      const result = await upsertDiscountCode(formData, user.organization_id, editingCode?.id);

      if (!result.success) {
        throw new Error(result.error || 'Fout bij opslaan van kortingscode');
      }

      await fetchData();
      handleModalClose();
    } catch (err: unknown) {
      console.error('Error saving discount code:', err);
      const message =
        err instanceof Error ? err.message : 'Er is een fout opgetreden bij het opslaan';
      setPageError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (codeId: string) => {
    if (!user?.organization_id) {
      return;
    }

    try {
      const result = await deleteDiscountCode(codeId, user.organization_id);

      if (!result.success) {
        toast.error(result.error || 'Fout bij verwijderen van kortingscode');
        return;
      }

      toast.success('Kortingscode succesvol verwijderd');
      handleModalClose();
      await fetchData();
    } catch (err: unknown) {
      console.error('Error deleting discount code:', err);
      const message =
        err instanceof Error ? err.message : 'Er is een fout opgetreden bij het verwijderen';
      toast.error(message);
    }
  };

  const getStatusBadge = (code: DiscountCodeWithTrips): StatusBadge => {
    const now = normalizeToStartOfDay(new Date());
    return buildStatusBadge(code, now);
  };

  const filteredCodes = discountCodes.filter((code) => {
    if (!searchTerm.trim()) {
      return true;
    }
    return code.code.toLowerCase().includes(searchTerm.toLowerCase().trim());
  });

  const columns = buildColumns(getStatusBadge);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white shadow">
              <div className="h-12 rounded-t-lg bg-gray-200"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 border-b border-gray-200 bg-gray-100"></div>
              ))}
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (pageError && discountCodes.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen" />
        <PageContainer>
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{pageError}</p>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-kortingscodes" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle
            title="Kortingscodes"
            subtitle={`${discountCodes.length} kortingscodes`}
            className="mb-0"
          />

          <div className="flex items-center space-x-4">
            {/* Search */}
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                <svg
                  className="h-5 w-5 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 pr-3 pl-10 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            {/* New Code Button */}
            <button
              onClick={handleNewCode}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              Nieuwe kortingscode toevoegen
            </button>
          </div>
        </div>

        {pageError && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{pageError}</p>
          </div>
        )}

        {/* Discount Codes Table */}
        <DashboardTable
          data={filteredCodes}
          columns={columns}
          onRowClick={handleRowClick}
          loading={loading}
        />

        <EmptyCodesMessage
          filteredCount={filteredCodes.length}
          totalCount={discountCodes.length}
          isLoading={loading}
          searchTerm={searchTerm}
        />
      </PageContainer>

      {/* Create/Edit Modal */}
      {showModal && (
        <DiscountCodeModal
          isOpen={showModal}
          onClose={handleModalClose}
          onSave={handleSave}
          onDelete={handleDelete}
          editingCode={editingCode}
          trips={trips}
          saving={saving}
          organizationId={user?.organization_id}
        />
      )}
    </div>
  );
}
