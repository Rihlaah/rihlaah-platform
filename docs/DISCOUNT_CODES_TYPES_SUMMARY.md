# Discount Codes - TypeScript Types Summary

## ✅ Types Generated

### 1. Enums

- `DiscountType`: `'fixed' | 'percentage'`
- `DiscountScope`: `'total' | 'per_pax'`

### 2. Core Interfaces

#### `DiscountCode`

Complete interface voor de `discount_codes` tabel:

- `id`, `organisatie_id`, `code`, `value`
- `discount_type`, `discount_scope`
- `applies_to_all_trips`, `min_booking_amount`, `max_uses`, `used_count`
- `starts_at`, `expires_at`
- `created_at`, `updated_at`

#### `DiscountCodeTrip`

Junction table tussen `discount_codes` en `trips`:

- `id`, `discount_code_id`, `trip_id`, `created_at`

#### `DiscountCodeWithTrips`

Extended interface voor discount codes met gerelateerde trips:

- Extends `DiscountCode`
- Adds optional `trips?: Trip[]`

### 3. Form Data Types

#### `DiscountCodeFormData`

Voor het aanmaken/bewerken van discount codes:

- Alle velden van `DiscountCode` (behalve `id`, `used_count`, timestamps)
- `trip_ids?: string[]` - Array van trip IDs wanneer `applies_to_all_trips` false is

### 4. Booking Updates

#### `Booking` Interface

Nieuwe velden toegevoegd:

- `discount_code_id?: string | null` - FK naar `discount_codes.id`
- `discount_amount?: number | null` - Berekenende kortingsbedrag toegepast op deze boeking

#### `BookingWithDiscount` Interface

Extended interface voor bookings met discount code informatie:

- Extends `Booking`
- Adds optional `discount_code?: DiscountCode | null`

## 🔒 Security Trigger Understanding

### Database Trigger: `trg_validate_discount_org`

**Locatie:** Database trigger op `bookings` tabel (BEFORE INSERT OR UPDATE)

**Functionaliteit:**

- Valideert dat de `organisatie_id` van de gebruikte `discount_code` overeenkomt met de `organisation_id` van de boeking
- Gooit een `SECURITY VIOLATION` error als er een mismatch is
- Voorkomt cross-tenant data lekken op database niveau

**Implicaties voor Frontend/Backend:**

- ✅ We hoeven niet bang te zijn voor cross-tenant data lekken (database blokkeert dit)
- ⚠️ We moeten errors netjes afvangen en tonen aan de gebruiker
- ⚠️ Error handling moet rekening houden met `SECURITY VIOLATION` errors

**Error Handling Pattern:**

```typescript
try {
  // Booking creation/update with discount_code_id
} catch (error: any) {
  if (error.message?.includes('SECURITY VIOLATION')) {
    // Handle security violation - discount code doesn't belong to this organization
    return { success: false, error: 'De kortingscode is niet geldig voor deze organisatie.' };
  }
  // Handle other errors
}
```

## 📁 File Location

All types are defined in: `lib/types.ts`

## ✅ Confirmation

- [x] Discount code enums defined (`DiscountType`, `DiscountScope`)
- [x] `DiscountCode` interface created with all database fields
- [x] `DiscountCodeTrip` junction table interface created
- [x] `DiscountCodeWithTrips` extended interface created
- [x] `DiscountCodeFormData` form data type created
- [x] `Booking` interface updated with `discount_code_id` and `discount_amount`
- [x] `BookingWithDiscount` extended interface created
- [x] Security trigger `trg_validate_discount_org` understood and documented
- [x] Error handling implications documented
