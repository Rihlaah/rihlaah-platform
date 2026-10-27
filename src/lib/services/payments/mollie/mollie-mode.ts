// Whether Mollie calls run in test mode. Kept free of imports so the shared
// online-payment readiness rule can use it without pulling the Mollie API
// client into every module that checks readiness.
export function isMollieTestMode(): boolean {
  return process.env.MOLLIE_MODE !== 'live';
}
