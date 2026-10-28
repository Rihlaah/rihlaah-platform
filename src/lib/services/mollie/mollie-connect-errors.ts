// Errors of the Mollie connect flow. MollieConnectError carries the HTTP
// status a JSON route answers with (like StripeConnectError); its message is
// shown to the organiser, so it never contains Mollie or database details.
export class MollieConnectError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'MollieConnectError';
  }
}

// A failed OAuth callback. `reason` is the short code put on the redirect
// back to Mijn organisatie (`?mollie=error&reason=<reason>`); the cause stays
// server-side for logs and alerts.
export class MollieCallbackError extends Error {
  constructor(
    public readonly reason: string,
    public readonly cause?: unknown,
  ) {
    super(`Mollie callback failed: ${reason}`);
    this.name = 'MollieCallbackError';
  }
}
