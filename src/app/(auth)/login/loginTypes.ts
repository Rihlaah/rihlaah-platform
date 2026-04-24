import type { UserOrganisation } from '@/lib/types';

export interface LoginState {
  email: string;
  password: string;
  loading: boolean;
  error: string;
  showOrganisationModal: boolean;
  showRoleModal: boolean;
  userOrganisations: UserOrganisation[];
  userRoles: string[];
  selectedOrganisatieId: string | null;
  authUserId: string | null;
}

export const INITIAL_LOGIN_STATE: LoginState = {
  email: '',
  password: '',
  loading: false,
  error: '',
  showOrganisationModal: false,
  showRoleModal: false,
  userOrganisations: [],
  userRoles: [],
  selectedOrganisatieId: null,
  authUserId: null,
};
