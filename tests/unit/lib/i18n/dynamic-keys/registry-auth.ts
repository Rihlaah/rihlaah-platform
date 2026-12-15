import { keyLiteralsIn, unionOf, valuesOf } from './domains';
import { type Exemption, type Lookup, lookup, under } from './registry';

// Card #703: the dynamic lookups of the sign-in, link, password and session screens (`auth`).

const SESSION_GUARD = 'src/lib/auth/session-guard.ts';
const FLOW_MESSAGES = 'src/lib/services/auth/flows/auth-flow-messages.ts';
const ACTIVATION_MESSAGES = 'src/lib/activation/activation-messages.ts';
const EMAIL_CHANGE_KEYS = 'src/lib/services/auth/account-email-change-keys.ts';
const PASSWORD_MESSAGES = 'src/lib/auth-policy/password-messages.ts';
const AUTH_ORIGINS = [
  'src/lib/services/auth',
  'src/lib/auth',
  'src/lib/activation',
  'src/lib/captcha',
  'src/app/(auth)',
  'src/hooks/useEmailChangeLink.ts',
];

/** `linkProblems.<group>.<status>` for every kind of link and every status of its token. */
function linkProblemKeys(): string[] {
  const groups = valuesOf(FLOW_MESSAGES, 'LINK_KIND_GROUPS');
  const statuses = valuesOf(FLOW_MESSAGES, 'LINK_TOKEN_STATUSES').filter((s) => s !== 'valid');
  return groups.flatMap((group) => statuses.map((status) => `linkProblems.${group}.${status}`));
}

/** Every key a failed flow, link check or notice can carry to a screen (relative to `auth`). */
function authFlowKeys(): string[] {
  return [
    ...keyLiteralsIn(AUTH_ORIGINS, 'auth'),
    ...valuesOf(FLOW_MESSAGES, 'FLOW_ERROR_KEYS'),
    ...valuesOf(ACTIVATION_MESSAGES, 'ACTIVATION_ERROR_KEYS'),
    ...valuesOf(EMAIL_CHANGE_KEYS, 'EMAIL_CHANGE_ERROR_KEYS'),
    ...linkProblemKeys(),
    ...valuesOf(SESSION_GUARD, 'LOGIN_NOTICE_KEYS'),
  ];
}

function loginErrorKeys(): string[] {
  return [
    'login.genericError',
    'login.userNotFound',
    'flowErrors.accountInactive',
    ...valuesOf(SESSION_GUARD, 'WEB_ACCESS_DENIED_KEY'),
  ];
}

const LOGIN_HANDLERS = 'src/app/(auth)/login/useLoginHandlers.ts';
const CAPTCHA_STATE = 'src/lib/captcha/captcha-challenge-state.ts';
const PASSPORT_FORM = 'src/app/pelgrim/update-passport/UpdatePassportForm.tsx';
const SELECT_ORGANIZATION = 'src/app/(auth)/select-organization/page.tsx';
const PASSWORD_INPUTS = 'src/components/forms';

export const AUTH_LOOKUPS: Lookup[] = [
  lookup(
    'src/app/(auth)/activeren/ActivationViews.tsx',
    'translate(`auth.${messageKey}`)',
    under('auth.', valuesOf(ACTIVATION_MESSAGES, 'ACTIVATION_ERROR_KEYS')),
  ),
  lookup(
    'src/app/(auth)/activeren/ActivationViews.tsx',
    "translate(reason === 'revoked' ? 'auth.activation.expiredRevoked' : 'auth.activation.expiredExpired')",
    ['auth.activation.expiredRevoked', 'auth.activation.expiredExpired'],
  ),
  lookup(
    'src/app/(auth)/login/LoginPage.tsx',
    'translate(noticeKey)',
    valuesOf(SESSION_GUARD, 'LOGIN_NOTICE_KEYS'),
    'auth',
  ),
  lookup(
    'src/app/(auth)/login/SecondFactorForm.tsx',
    'translate(`secondFactor.${kind}.switch`)',
    unionOf('src/app/(auth)/login/loginTypes.ts', 'SecondFactorKind').map(
      (kind) => `secondFactor.${kind}.switch`,
    ),
    'auth',
  ),
  lookup(LOGIN_HANDLERS, 'translate(errorKey)', loginErrorKeys(), 'auth'),
  lookup(LOGIN_HANDLERS, 'translate(GENERIC_ERROR_KEY)', ['login.genericError'], 'auth'),
  lookup(
    'src/app/(auth)/login/useSecondFactorStep.ts',
    'translate(GENERIC_ERROR_KEY)',
    ['login.genericError'],
    'auth',
  ),
  lookup(
    'src/app/(auth)/reset-password/ResetPasswordPage.tsx',
    'translate(titleKey)',
    ['linkPage.unusableTitle', 'linkPage.errorTitle'],
    'auth',
  ),
  lookup(
    'src/app/(auth)/reset-password/ResetPasswordPage.tsx',
    'translate(messageKey)',
    authFlowKeys(),
    'auth',
  ),
  lookup(SELECT_ORGANIZATION, 'translate(messageKey)', authFlowKeys(), 'auth'),
  lookup(
    'src/app/pelgrim/update-passport/UpdatePassportForm.tsx',
    'translate(state.errorKey)',
    [
      ...valuesOf(PASSPORT_FORM, 'TOKEN_MESSAGE_KEYS'),
      ...valuesOf(PASSPORT_FORM, 'GENERIC_ERROR_KEY'),
      ...valuesOf(PASSPORT_FORM, 'MISSING_FIELDS_ERROR_KEY'),
    ],
    'public.passportUpdate',
  ),
  lookup(
    'src/app/pelgrim/update-passport/UpdatePassportPage.tsx',
    'translate(`${kind}.title`)',
    under(
      '',
      valuesOf(
        'src/app/pelgrim/update-passport/UpdatePassportPage.tsx',
        'DEAD_LINK_KIND_BY_STATE',
      ).concat('invalidLink'),
      '.title',
    ),
    'public.passportUpdate',
  ),
  lookup(
    'src/app/pelgrim/update-passport/UpdatePassportPage.tsx',
    'translate(`${kind}.message`)',
    under(
      '',
      valuesOf(
        'src/app/pelgrim/update-passport/UpdatePassportPage.tsx',
        'DEAD_LINK_KIND_BY_STATE',
      ).concat('invalidLink'),
      '.message',
    ),
    'public.passportUpdate',
  ),
  lookup(
    'src/components/auth/CaptchaChallenge.tsx',
    'translate(`auth.${captcha.noticeKey}`)',
    under('auth.', [
      ...valuesOf(CAPTCHA_STATE, 'REQUIRED_KEY'),
      ...valuesOf(CAPTCHA_STATE, 'FAILED_KEY'),
      ...valuesOf(CAPTCHA_STATE, 'LOAD_FAILED_KEY'),
    ]),
  ),
  lookup(
    CAPTCHA_STATE,
    'dutch(key)',
    [
      ...valuesOf(CAPTCHA_STATE, 'REQUIRED_KEY'),
      ...valuesOf(CAPTCHA_STATE, 'FAILED_KEY'),
      ...valuesOf(CAPTCHA_STATE, 'LOAD_FAILED_KEY'),
    ],
    'auth',
  ),
  lookup(CAPTCHA_STATE, 'dutch(FAILED_KEY)', valuesOf(CAPTCHA_STATE, 'FAILED_KEY'), 'auth'),
  lookup(
    CAPTCHA_STATE,
    'dutch(LOAD_FAILED_KEY)',
    valuesOf(CAPTCHA_STATE, 'LOAD_FAILED_KEY'),
    'auth',
  ),
  lookup(CAPTCHA_STATE, 'dutch(REQUIRED_KEY)', valuesOf(CAPTCHA_STATE, 'REQUIRED_KEY'), 'auth'),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(`${mode}.title`)',
    modeKeys('title'),
    'auth.emailChangeLink',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(`${mode}.explanation`)',
    modeKeys('explanation'),
    'auth.emailChangeLink',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(`${mode}.button`)',
    modeKeys('button'),
    'auth.emailChangeLink',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(`emailChangeLink.${mode}.doneTitle`)',
    modeKeys('doneTitle').map((key) => `emailChangeLink.${key}`),
    'auth',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(`emailChangeLink.${mode}.doneText`)',
    modeKeys('doneText').map((key) => `emailChangeLink.${key}`),
    'auth',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(titleKey)',
    ['linkPage.unusableTitle', 'linkPage.errorTitle'],
    'auth',
  ),
  lookup(
    'src/components/auth/EmailChangeLinkPage.tsx',
    'translate(messageKey)',
    authFlowKeys(),
    'auth',
  ),
  lookup(
    'src/components/admin-org-session/AdminOrganizationPicker.tsx',
    'translate(`status.${organization.status}`)',
    under('status.', ['active', 'inactive', 'pending']),
    'auth.selectOrganization',
  ),
  lookup(
    'src/components/admin-org-session/AdminSecondFactorNotice.tsx',
    'translate(adminGapKey(gap))',
    unionOf('src/lib/auth/admin-second-factor.ts', 'AdminSecondFactorGap').map(
      (gap) => `adminSecondFactor.${gap}`,
    ),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/NewPasswordFields.tsx`,
    'translate(passwordProblemKey(problem))',
    valuesOf(PASSWORD_MESSAGES, 'PROBLEM_KEYS'),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/NewPasswordFields.tsx`,
    'translate(WEAK_PASSWORD_FALLBACK_KEY)',
    valuesOf(PASSWORD_MESSAGES, 'WEAK_PASSWORD_FALLBACK_KEY'),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/PasswordChecklist.tsx`,
    'translate(passwordProblemKey(item.problem))',
    valuesOf(PASSWORD_MESSAGES, 'PROBLEM_KEYS'),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/PasswordChecklist.tsx`,
    'translate(`passwordPolicy.status.${item.status}`)',
    under('passwordPolicy.status.', ['neutral', 'pass', 'fail']),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/PasswordStrengthMeter.tsx`,
    'translate(passwordStrengthKey(score))',
    valuesOf(PASSWORD_MESSAGES, 'STRENGTH_KEYS'),
    'auth',
  ),
  lookup(
    `${PASSWORD_INPUTS}/PasswordStrengthMeter.tsx`,
    "translate(typing ? 'passwordPolicy.strength.checking' : 'passwordPolicy.strength.empty')",
    ['passwordPolicy.strength.checking', 'passwordPolicy.strength.empty'],
    'auth',
  ),
  lookup(
    'src/hooks/useLoginEmailChange.ts',
    'translate(emailChangeErrorKey(outcome.errorCode))',
    [
      ...valuesOf(EMAIL_CHANGE_KEYS, 'EMAIL_CHANGE_ERROR_KEYS'),
      ...valuesOf(EMAIL_CHANGE_KEYS, 'GENERIC_EMAIL_CHANGE_KEY'),
    ],
    'auth',
  ),
  lookup('src/hooks/useSessionGuard.ts', 'translate(messageKey)', sessionKeys()),
  lookup('src/hooks/useSessionGuard.ts', 'translate(DRAFT_RESTORED_KEY)', [
    'session.draftRestored',
  ]),
  lookup('src/hooks/useSessionGuard.ts', 'translate(SERVER_UNREACHABLE_KEY)', [
    'session.serverUnreachable',
  ]),
  lookup('src/hooks/useDashboardGuard.ts', 'translate(SERVER_UNREACHABLE_KEY)', [
    'session.serverUnreachable',
  ]),
  lookup(
    ACTIVATION_MESSAGES,
    'translate(activationErrorKey(errorCode))',
    valuesOf(ACTIVATION_MESSAGES, 'ACTIVATION_ERROR_KEYS'),
    'auth',
  ),
  lookup(
    'src/lib/services/auth/account-email-change.ts',
    'dutch(emailChangeErrorKey(errorCode))',
    valuesOf(EMAIL_CHANGE_KEYS, 'EMAIL_CHANGE_ERROR_KEYS'),
    'auth',
  ),
  lookup(
    'src/lib/services/auth/account-email-change.ts',
    'dutch(GENERIC_EMAIL_CHANGE_KEY)',
    valuesOf(EMAIL_CHANGE_KEYS, 'GENERIC_EMAIL_CHANGE_KEY'),
    'auth',
  ),
  lookup(
    'src/lib/services/auth/account-email-change.ts',
    'dutch(key)',
    valuesOf(EMAIL_CHANGE_KEYS, 'EMAIL_CHANGE_ERROR_KEYS'),
    'auth',
  ),
  lookup(
    FLOW_MESSAGES,
    'dutchAuthText(flowErrorKey(errorCode, overrides))',
    authFlowKeys(),
    'auth',
  ),
  lookup(FLOW_MESSAGES, 'dutchAuthText(GENERIC_FLOW_KEY)', ['flowErrors.generic'], 'auth'),
  lookup(
    FLOW_MESSAGES,
    'dutchAuthText(LEGACY_RESET_LINK_KEY)',
    ['linkProblems.legacyReset'],
    'auth',
  ),
  lookup(FLOW_MESSAGES, 'dutchAuthText(unusableLinkKey(kind, status))', linkProblemKeys(), 'auth'),
  lookup(
    'src/lib/services/auth/flows/flow-failure-text.ts',
    'translateAuth(failure.messageKey)',
    authFlowKeys(),
    'auth',
  ),
  lookup(
    'src/app/dashboard/organisator/profiel/page.tsx',
    'translate(role)',
    valuesOf('src/app/dashboard/organisator/profiel/page.tsx', 'KNOWN_ROLES'),
    'profile.roles',
  ),
  lookup(
    'src/app/dashboard/organisator/profiel/page.tsx',
    'translate(primary)',
    valuesOf('src/app/dashboard/organisator/profiel/page.tsx', 'KNOWN_ROLES'),
    'profile.roles',
  ),
  lookup(
    'src/components/modals/OrganizationSelectModal.tsx',
    'translate(role)',
    valuesOf('src/components/modals/OrganizationSelectModal.tsx', 'KNOWN_ROLES'),
    'auth.roleNames',
  ),
  lookup(
    'src/components/modals/OrganizationSelectModal.tsx',
    'translate(status)',
    valuesOf('src/components/modals/OrganizationSelectModal.tsx', 'KNOWN_STATUSES'),
    'auth.selectOrganization.status',
  ),
  lookup(
    'src/components/modals/RoleSelectModal.tsx',
    'translate(role)',
    ['organizer', 'guide', 'pilgrim'],
    'auth.roleNames',
  ),
];

function modeKeys(part: string): string[] {
  return unionOf('src/hooks/useEmailChangeLink.ts', 'EmailChangeLinkMode').map(
    (mode) => `${mode}.${part}`,
  );
}

function sessionKeys(): string[] {
  return [
    ...valuesOf(SESSION_GUARD, 'SESSION_EXPIRED_KEY'),
    ...valuesOf(SESSION_GUARD, 'SIGNED_OUT_OTHER_TAB_KEY'),
  ];
}

export const AUTH_EXEMPTIONS: Exemption[] = [];
