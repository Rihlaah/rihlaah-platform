// Booking Module - Gender Normalization Test Cases
// Test cases for normalizeGender function

import { assertEquals, assertThrows } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { normalizeGender } from "./gender.utils.ts";

Deno.test("normalizeGender: 'man' variations → 'man'", () => {
  assertEquals(normalizeGender("man"), "man");
  assertEquals(normalizeGender("Man"), "man");
  assertEquals(normalizeGender("MAN"), "man");
  assertEquals(normalizeGender("m"), "man");
  assertEquals(normalizeGender("M"), "man");
  assertEquals(normalizeGender("male"), "man");
  assertEquals(normalizeGender("Male"), "man");
  assertEquals(normalizeGender("MALE"), "man");
});

Deno.test("normalizeGender: 'vrouw' variations → 'vrouw'", () => {
  assertEquals(normalizeGender("vrouw"), "vrouw");
  assertEquals(normalizeGender("Vrouw"), "vrouw");
  assertEquals(normalizeGender("VROUW"), "vrouw");
  assertEquals(normalizeGender("v"), "vrouw");
  assertEquals(normalizeGender("V"), "vrouw");
  assertEquals(normalizeGender("female"), "vrouw");
  assertEquals(normalizeGender("Female"), "vrouw");
  assertEquals(normalizeGender("FEMALE"), "vrouw");
  assertEquals(normalizeGender("f"), "vrouw");
  assertEquals(normalizeGender("F"), "vrouw");
});

Deno.test("normalizeGender: whitespace handling", () => {
  assertEquals(normalizeGender("  man  "), "man");
  assertEquals(normalizeGender("  vrouw  "), "vrouw");
  assertEquals(normalizeGender("\tman\t"), "man");
  assertEquals(normalizeGender("\nvrouw\n"), "vrouw");
});

Deno.test("normalizeGender: null/empty throws error", () => {
  assertThrows(
    () => normalizeGender(null),
    Error,
    "Gender is required and cannot be null or empty",
  );
  assertThrows(
    () => normalizeGender(undefined),
    Error,
    "Gender is required and cannot be null or empty",
  );
  assertThrows(
    () => normalizeGender(""),
    Error,
    "Gender is required and cannot be null or empty",
  );
  assertThrows(
    () => normalizeGender("   "),
    Error,
    "Gender is required and cannot be null or empty",
  );
});

Deno.test("normalizeGender: invalid values throw error", () => {
  assertThrows(
    () => normalizeGender("anders"),
    Error,
    'Invalid gender value: "anders"',
  );
  assertThrows(
    () => normalizeGender("other"),
    Error,
    'Invalid gender value: "other"',
  );
  assertThrows(
    () => normalizeGender("x"),
    Error,
    'Invalid gender value: "x"',
  );
  assertThrows(
    () => normalizeGender("123"),
    Error,
    'Invalid gender value: "123"',
  );
});

