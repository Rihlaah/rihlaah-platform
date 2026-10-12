import { describe, expect, it } from 'vitest';

import { parsePlatformAccessDenial } from '@/app/(auth)/login/PlatformAccessNotice';

// Card #281: admins act as an organizer through a grant, so no account is
// turned away by the platform access policy and no denial reason exists.
describe('parsePlatformAccessDenial', () => {
  it.each([
    '',
    '?error=account_deactivated',
    '?error=<script>',
    '?error=admin-use-admin-app',
    '?error=toString',
  ])('ignores %j', (search) => {
    expect(parsePlatformAccessDenial(search)).toBeNull();
  });
});
