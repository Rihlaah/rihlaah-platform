'use client';

import React, { useState } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

import { staleTimes } from '@/lib/query-keys';
import PosthogIdentity from '@/components/observability/PosthogIdentity';

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: staleTimes.standard,
        // 10 minutes
        gcTime: 600_000,
        // Dashboards run heavy aggregate queries; focus refetch would cause
        // surprise load spikes. Volatile data gets freshness via staleTimes.volatile.
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });
}

export default function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <PosthogIdentity />
      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
