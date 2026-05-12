import type { UserOrganization } from '@/lib/types';

export interface LoginState {
  email: string;
  password: string;
  loading: boolean;
  error: string;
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
  showOrganizationModal: false,
  showRoleModal: false,
  userOrganizations: [],
  userRoles: [],
  selectedOrganizationId: null,
  authUserId: null,
};
