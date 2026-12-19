// The Google Analytics events of the Demo Travel Hajj page: the same names as on the other Hajj
// pages. No personal data. The file is the same in rihlaah-platform and in the Demo Travel site.

export type SendGaEvent = (name: string, params: Record<string, unknown>) => void;

export interface HajjGaTracker {
  track: (type: string, detail?: { stepKey?: string | null; target?: string | null }) => void;
  registered: (companions: unknown) => void;
}

export function createHajjGaTracker(season: string, send: SendGaEvent): HajjGaTracker {
  // The page opens on a step by itself: only the steps after it are the visitor's choice.
  const viewedSteps = new Set<string>();
  const stepViewed = (stepKey: string) => {
    const isFirst = viewedSteps.size === 0;
    if (!viewedSteps.has(stepKey) && !isFirst) {
      send('hajj_step_view', { season, step_key: stepKey });
    }
    viewedSteps.add(stepKey);
  };
  return {
    track(type, detail = {}) {
      if (type === 'step_view' && detail.stepKey) {
        stepViewed(detail.stepKey);
      } else if (type === 'form_start') {
        send('hajj_registration_start', { season });
      } else if (type === 'photo_added') {
        send('hajj_photo_tool_used', { season, kind: detail.target });
      }
    },
    registered: (companions) => send('hajj_registration_submit', { season, companions }),
  };
}
