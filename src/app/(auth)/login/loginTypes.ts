import type { UserOrganization } from '@/lib/types';

/** Card #691: which code the second step of the sign-in asks for (null = no step). */
export type SecondFactorKind = 'code' | 'recovery';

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
  secondFactor: SecondFactorKind | null;
  secondFactorCode: string;
  /** Set after a recovery code was spent: 2FA is off, the user must read it. */
  recoveryNoticeUserId: string | null;
  /** True from a correct code until the next page opens: the loader replaces the form. */
  signingIn: boolean;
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
  secondFactor: null,
  secondFactorCode: '',
  recoveryNoticeUserId: null,
  signingIn: false,
};
