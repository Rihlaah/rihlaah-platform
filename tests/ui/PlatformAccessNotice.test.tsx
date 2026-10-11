import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
  parsePlatformAccessDenial,
  PlatformAccessNotice,
} from '@/app/(auth)/login/PlatformAccessNotice';

const ORIGINAL_ADMIN_URL = process.env.NEXT_PUBLIC_ADMIN_URL;

afterEach(() => {
  if (ORIGINAL_ADMIN_URL === undefined) {
    delete process.env.NEXT_PUBLIC_ADMIN_URL;
  } else {
    process.env.NEXT_PUBLIC_ADMIN_URL = ORIGINAL_ADMIN_URL;
  }
});

describe('parsePlatformAccessDenial', () => {
  it('reads the admin-app denial from the login query', () => {
    expect(parsePlatformAccessDenial('?error=admin-use-admin-app')).toBe('admin-use-admin-app');
  });

  it.each(['', '?error=account_deactivated', '?error=<script>'])('ignores %j', (search) => {
    expect(parsePlatformAccessDenial(search)).toBeNull();
  });
});

describe('PlatformAccessNotice', () => {
  it('tells an admin to use the admin app and links to it', () => {
    process.env.NEXT_PUBLIC_ADMIN_URL = 'https://admin.rihlaah.test';

    render(<PlatformAccessNotice reason="admin-use-admin-app" />);

    expect(screen.getByRole('alert')).toHaveTextContent('beheeromgeving');
    expect(screen.getByRole('link', { name: 'Naar de beheeromgeving' })).toHaveAttribute(
      'href',
      'https://admin.rihlaah.test',
    );
  });

  it('hides the link when no admin URL is configured', () => {
    delete process.env.NEXT_PUBLIC_ADMIN_URL;

    render(<PlatformAccessNotice reason="admin-use-admin-app" />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
