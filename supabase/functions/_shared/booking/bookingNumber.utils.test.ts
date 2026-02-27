// Booking Module - Booking Number Generation Test Cases
// Test cases for generateBookingNumberForOrganisation function

import { assertEquals, assertRejects } from 'https://deno.land/std@0.168.0/testing/asserts.ts';

import { generateBookingNumberForOrganisation } from './bookingNumber.utils.ts';

// Mock Supabase client for testing
function createMockSupabaseClient(mockRpcResponse: any, mockRpcError: any = null) {
  return {
    rpc: async (functionName: string, params: any) => {
      if (mockRpcError) {
        return { data: null, error: mockRpcError };
      }
      return { data: mockRpcResponse, error: null };
    },
    from: (table: string) => ({
      insert: (data: any) => ({
        select: () => ({
          single: async () => ({ data: data, error: null }),
        }),
      }),
    }),
  };
}

Deno.test('generateBookingNumberForOrganisation: first booking number = 001', async () => {
  const mockClient = createMockSupabaseClient(1);

  const bookingNumber = await generateBookingNumberForOrganisation(
    mockClient,
    '123e4567-e89b-12d3-a456-426614174000',
    'UM2025',
  );

  assertEquals(bookingNumber, 'BOOKING-UM2025-001');
});

Deno.test('generateBookingNumberForOrganisation: subsequent numbers increment', async () => {
  const mockClient1 = createMockSupabaseClient(1);
  const mockClient2 = createMockSupabaseClient(2);
  const mockClient3 = createMockSupabaseClient(3);

  const bookingNumber1 = await generateBookingNumberForOrganisation(
    mockClient1,
    '123e4567-e89b-12d3-a456-426614174000',
    'UM2025',
  );
  const bookingNumber2 = await generateBookingNumberForOrganisation(
    mockClient2,
    '123e4567-e89b-12d3-a456-426614174000',
    'UM2025',
  );
  const bookingNumber3 = await generateBookingNumberForOrganisation(
    mockClient3,
    '123e4567-e89b-12d3-a456-426614174000',
    'UM2025',
  );

  assertEquals(bookingNumber1, 'BOOKING-UM2025-001');
  assertEquals(bookingNumber2, 'BOOKING-UM2025-002');
  assertEquals(bookingNumber3, 'BOOKING-UM2025-003');
});

Deno.test(
  'generateBookingNumberForOrganisation: different trip codes, same increment',
  async () => {
    const mockClient = createMockSupabaseClient(5);

    const bookingNumber1 = await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    );
    const bookingNumber2 = await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'HAJJ2025',
    );
    const bookingNumber3 = await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'RAMADAN2026',
    );

    // All use same increment (5) because it's global per organisation
    assertEquals(bookingNumber1, 'BOOKING-UM2025-005');
    assertEquals(bookingNumber2, 'BOOKING-HAJJ2025-005');
    assertEquals(bookingNumber3, 'BOOKING-RAMADAN2026-005');
  },
);

Deno.test(
  'generateBookingNumberForOrganisation: different organisations = independent sequences',
  async () => {
    const mockClient1 = createMockSupabaseClient(1);
    const mockClient2 = createMockSupabaseClient(1);

    const bookingNumber1 = await generateBookingNumberForOrganisation(
      mockClient1,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    );
    const bookingNumber2 = await generateBookingNumberForOrganisation(
      mockClient2,
      '223e4567-e89b-12d3-a456-426614174001',
      'UM2025',
    );

    // Both start at 001 because they're different organisations
    assertEquals(bookingNumber1, 'BOOKING-UM2025-001');
    assertEquals(bookingNumber2, 'BOOKING-UM2025-001');
  },
);

Deno.test('generateBookingNumberForOrganisation: zero-padding works correctly', async () => {
  const mockClient1 = createMockSupabaseClient(1);
  const mockClient9 = createMockSupabaseClient(9);
  const mockClient10 = createMockSupabaseClient(10);
  const mockClient99 = createMockSupabaseClient(99);
  const mockClient100 = createMockSupabaseClient(100);
  const mockClient1000 = createMockSupabaseClient(1000);

  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient1,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-001',
  );
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient9,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-009',
  );
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient10,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-010',
  );
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient99,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-099',
  );
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient100,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-100',
  );
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient1000,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    ),
    'BOOKING-UM2025-1000',
  );
});

Deno.test('generateBookingNumberForOrganisation: trip code sanitization', async () => {
  const mockClient = createMockSupabaseClient(1);

  // Test lowercase conversion
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'um2025',
    ),
    'BOOKING-UM2025-001',
  );

  // Test special character removal
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM-2025!',
    ),
    'BOOKING-UM2025-001',
  );

  // Test whitespace removal
  assertEquals(
    await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      '  UM2025  ',
    ),
    'BOOKING-UM2025-001',
  );
});

Deno.test('generateBookingNumberForOrganisation: invalid organisationId throws error', async () => {
  const mockClient = createMockSupabaseClient(1);

  await assertRejects(
    async () => {
      await generateBookingNumberForOrganisation(mockClient, '', 'UM2025');
    },
    Error,
    'organisationId is required',
  );

  await assertRejects(
    async () => {
      await generateBookingNumberForOrganisation(mockClient, null as any, 'UM2025');
    },
    Error,
    'organisationId is required',
  );
});

Deno.test('generateBookingNumberForOrganisation: invalid tripCode throws error', async () => {
  const mockClient = createMockSupabaseClient(1);

  await assertRejects(
    async () => {
      await generateBookingNumberForOrganisation(
        mockClient,
        '123e4567-e89b-12d3-a456-426614174000',
        '',
      );
    },
    Error,
    'tripCode is required',
  );

  await assertRejects(
    async () => {
      await generateBookingNumberForOrganisation(
        mockClient,
        '123e4567-e89b-12d3-a456-426614174000',
        '   ',
      );
    },
    Error,
    'tripCode is required',
  );

  await assertRejects(
    async () => {
      await generateBookingNumberForOrganisation(
        mockClient,
        '123e4567-e89b-12d3-a456-426614174000',
        '!@#$%',
      );
    },
    Error,
    'Invalid tripCode',
  );
});

Deno.test(
  'generateBookingNumberForOrganisation: handles sequence creation on first use',
  async () => {
    // Mock client that first errors (sequence doesn't exist), then succeeds after insert
    let callCount = 0;
    const mockClient = {
      rpc: async (functionName: string, params: any) => {
        callCount++;
        if (callCount === 1) {
          // First call: sequence doesn't exist
          return {
            data: null,
            error: { code: 'P0001', message: 'Organisation sequence not found' },
          };
        }
        // Second call: sequence exists after insert
        return { data: 1, error: null };
      },
      from: (table: string) => ({
        insert: (data: any) => ({
          select: () => ({
            single: async () => ({ data: data, error: null }),
          }),
        }),
      }),
    };

    const bookingNumber = await generateBookingNumberForOrganisation(
      mockClient,
      '123e4567-e89b-12d3-a456-426614174000',
      'UM2025',
    );

    assertEquals(bookingNumber, 'BOOKING-UM2025-001');
    assertEquals(callCount, 2); // Should retry after creating sequence
  },
);

Deno.test('generateBookingNumberForOrganisation: concurrent calls simulation', async () => {
  // Simulate concurrent calls by creating multiple promises
  const mockClient = createMockSupabaseClient(1);
  const organisationId = '123e4567-e89b-12d3-a456-426614174000';
  const tripCode = 'UM2025';

  // Note: In real scenario, each call would get a different increment
  // This test just verifies the function works with concurrent-style calls
  const promises = Array.from({ length: 5 }, (_, i) => {
    const client = createMockSupabaseClient(i + 1);
    return generateBookingNumberForOrganisation(client, organisationId, tripCode);
  });

  const results = await Promise.all(promises);

  // Each should have unique increment
  assertEquals(results[0], 'BOOKING-UM2025-001');
  assertEquals(results[1], 'BOOKING-UM2025-002');
  assertEquals(results[2], 'BOOKING-UM2025-003');
  assertEquals(results[3], 'BOOKING-UM2025-004');
  assertEquals(results[4], 'BOOKING-UM2025-005');
});
