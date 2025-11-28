// Booking Module - Gender Validation Test Cases
// Test cases for gender validation in booking schemas

import { assertEquals, assertThrows } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";
import { BookingCreateInputSchema, BookingCompleteInputSchema } from "./booking.schemas.ts";

Deno.test("BookingCreateInputSchema: gender is required", () => {
  const validInput = {
    trip_id: "123e4567-e89b-12d3-a456-426614174000",
    organisation_id: "123e4567-e89b-12d3-a456-426614174001",
    room_selection: [],
    pilgrims_count: 1,
    payment_method: "full" as const,
    main_booker: {
      gender: "man",
      first_name: "John",
      last_name: "Doe",
      email: "john@example.com",
    },
  };

  // Should pass with gender
  const result = BookingCreateInputSchema.parse(validInput);
  assertEquals(result.main_booker.gender, "man");

  // Should fail without gender
  const invalidInput = {
    ...validInput,
    main_booker: {
      ...validInput.main_booker,
      gender: undefined,
    },
  };

  assertThrows(
    () => BookingCreateInputSchema.parse(invalidInput),
    z.ZodError,
  );

  // Should fail with empty gender
  const emptyGenderInput = {
    ...validInput,
    main_booker: {
      ...validInput.main_booker,
      gender: "",
    },
  };

  assertThrows(
    () => BookingCreateInputSchema.parse(emptyGenderInput),
    z.ZodError,
  );
});

Deno.test("BookingCompleteInputSchema: gender is required for each pilgrim", () => {
  const validInput = {
    token: "test-token-123",
    pilgrims: [
      {
        booking_pilgrim_id: "123e4567-e89b-12d3-a456-426614174000",
        first_name: "John",
        last_name: "Doe",
        gender: "man",
      },
      {
        booking_pilgrim_id: "123e4567-e89b-12d3-a456-426614174001",
        first_name: "Jane",
        last_name: "Doe",
        gender: "vrouw",
      },
    ],
  };

  // Should pass with gender for all pilgrims
  const result = BookingCompleteInputSchema.parse(validInput);
  assertEquals(result.pilgrims[0].gender, "man");
  assertEquals(result.pilgrims[1].gender, "vrouw");

  // Should fail if any pilgrim is missing gender
  const invalidInput = {
    ...validInput,
    pilgrims: [
      {
        ...validInput.pilgrims[0],
        gender: undefined,
      },
      validInput.pilgrims[1],
    ],
  };

  assertThrows(
    () => BookingCompleteInputSchema.parse(invalidInput),
    z.ZodError,
  );

  // Should fail if any pilgrim has empty gender
  const emptyGenderInput = {
    ...validInput,
    pilgrims: [
      {
        ...validInput.pilgrims[0],
        gender: "",
      },
      validInput.pilgrims[1],
    ],
  };

  assertThrows(
    () => BookingCompleteInputSchema.parse(emptyGenderInput),
    z.ZodError,
  );
});

