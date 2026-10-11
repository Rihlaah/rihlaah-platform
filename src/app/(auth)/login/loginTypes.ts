import type { PlatformAccessDenialReason } from '@/lib/auth/platform-access';
import type { UserOrganization } from '@/lib/types';

export interface LoginState {
  email: string;
  password: string;
  loading: boolean;
  error: string;
  /** Set when the platform access policy turned the account away. */
  platformAccessDenial: PlatformAccessDenialReason | null;
  showOrganizationModal: boolean;
  showRoleModal: boolean;
  userOrganizations: UserOrganization[];
  userRoles: string[];
  selectedOrganizationId: string | null;
  authUserId: string | null;
}

export const INITIAL_LOGIN_STATE: LoginState = {
  email: '',
  password: '',
  loading: false,
  error: '',
  platformAccessDenial: null,
  showOrganizationModal: false,
  showRoleModal: false,
  userOrganizations: [],
  userRoles: [],
  selectedOrganizationId: null,
  authUserId: null,
};
