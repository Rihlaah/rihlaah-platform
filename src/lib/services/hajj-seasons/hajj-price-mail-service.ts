import 'server-only';

import { sendHajjPricesKnown } from '@/lib/email/hajj-prices-known';
import {
  claimHajjPriceSubscribers,
  countWaitingForHajjPrices,
  type HajjPriceSubscriber,
  releaseHajjPriceSubscribers,
} from '@/lib/repositories/hajj-price-subscription-repository';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { hajjSeasonLink } from '@/lib/services/hajj-package-link/package-link';

import { HajjSeasonStateError } from './hajj-season-errors';
import { openWritableSeason, type SeasonRequest } from './hajj-season-service';

import type { HajjPriceMailResult } from './hajj-season-types';

// Card #764: "Prijzen zijn bekend: stuur mail". Everyone who asked for it on the Hajj page gets one
// mail. An address is claimed right before its mail, so nobody gets it twice; one whose mail fails
// waits again. A request only starts a next mail within its time budget; the browser asks again.

const CLAIM_SIZE = 10;
const TIME_BUDGET_MS = 40_000;

type Mail = (email: string) => Promise<boolean>;

async function sendTo(subscriber: HajjPriceSubscriber, mail: Mail): Promise<boolean> {
  try {
    return await mail(subscriber.email);
  } catch (error: unknown) {
    console.error('[hajj-price-mail] one mail failed', error);
    return false;
  }
}

async function sendClaimed(
  seasonId: string,
  mail: Mail,
): Promise<{ sent: number; failed: string[] }> {
  const deadline = Date.now() + TIME_BUDGET_MS;
  const failed: string[] = [];
  let sent = 0;
  try {
    let claimed = await claimHajjPriceSubscribers(seasonId, CLAIM_SIZE);
    while (claimed.length > 0) {
      for (const subscriber of claimed) {
        const isSent = await sendTo(subscriber, mail);
        sent += isSent ? 1 : 0;
        failed.push(...(isSent ? [] : [subscriber.id]));
      }
      claimed = Date.now() < deadline ? await claimHajjPriceSubscribers(seasonId, CLAIM_SIZE) : [];
    }
  } finally {
    await releaseHajjPriceSubscribers(failed);
  }
  return { sent, failed };
}

export async function mailHajjPricesKnown(request: SeasonRequest): Promise<HajjPriceMailResult> {
  const { opened, row } = await openWritableSeason(request);
  if (row.status !== 'published') {
    throw new HajjSeasonStateError();
  }
  const { client, organizationId } = opened;
  const { branding } = await getOrganizationBranding(organizationId);
  const props = {
    branding,
    seasonLabel: seasonDisplayLabel(row.label, row.expected_start_date),
    pageUrl: await hajjSeasonLink({ organizationId, seasonSlug: row.slug }),
  };
  const { sent, failed } = await sendClaimed(
    row.id,
    async (to) => (await sendHajjPricesKnown({ to, organizationId, props })).success,
  );
  const waiting = await countWaitingForHajjPrices(client, row.id);
  return { sent, failed: failed.length, waiting };
}
