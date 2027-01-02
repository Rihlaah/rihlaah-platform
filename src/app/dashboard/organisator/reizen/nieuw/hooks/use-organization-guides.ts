import { useQuery } from '@tanstack/react-query';

import { guideService } from '@/lib/database';
import { queryKeys, staleTimes } from '@/lib/query-keys';

import type { Guide } from '@/lib/types';

const NO_GUIDES: Guide[] = [];

/** The begeleiders to choose from; empty while loading or when they cannot be read. */
export function useOrganizationGuides(organizationId: string): Guide[] {
  const { data = NO_GUIDES } = useQuery({
    queryKey: queryKeys.guides.options(organizationId),
    queryFn: () => guideService.getByOrganizationId(organizationId),
    staleTime: staleTimes.session,
  });
  return data;
}

export const guideNameOf = (guide: Guide): string => `${guide.first_name} ${guide.last_name}`;
