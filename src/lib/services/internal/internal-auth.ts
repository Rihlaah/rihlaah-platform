import { InternalAuthError, InternalConfigError } from './internal-service-errors';

export function verifyAdminSecret(adminSecret: string | null): void {
  const expectedSecret = process.env.ADMIN_SECRET;
  if (!expectedSecret) {
    throw new InternalConfigError('ADMIN_SECRET not configured');
  }
  if (!adminSecret || adminSecret !== expectedSecret) {
    throw new InternalAuthError('Invalid admin secret');
  }
}
