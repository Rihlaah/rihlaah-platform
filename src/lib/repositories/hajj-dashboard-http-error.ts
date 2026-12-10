// Card #683: an organiser Hajj dashboard request that did not succeed. Kept apart from the
// browser client so a component can test for "not found" without loading the Supabase client.

export class HajjDashboardHttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Hajj dashboard request failed with status ${status}`);
    this.name = 'HajjDashboardHttpError';
    this.status = status;
  }
}
