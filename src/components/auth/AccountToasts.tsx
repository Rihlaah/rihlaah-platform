import { toast } from 'sonner';

import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';

const ACCOUNT_TOAST_DURATION_MS = 5000;

export function showAccountSuccessToast(message: string): void {
  toast.custom(() => <SuccessToast message={message} />, { duration: ACCOUNT_TOAST_DURATION_MS });
}

export function showAccountErrorToast(message: string): void {
  toast.custom(() => <ErrorToast message={message} />, { duration: ACCOUNT_TOAST_DURATION_MS });
}
