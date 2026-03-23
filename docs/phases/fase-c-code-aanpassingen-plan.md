# Fase C: Code Aanpassingen Plan - Role naar Array

## Analyse Resultaten

**Huidige staat:**

- Datatype: `text` (NOT NULL)
- Constraint: `users_role_check` (CHECK constraint met 4 waarden)
- Index: `idx_users_role` (btree)
- Huidige waarden: admin (1), organisator (12), guide (8), pilgrim (166)

**Doel:**

- Datatype: `text[]` (array)
- Constraint: Array check met `role <@ ARRAY[...]`
- Index: GIN index voor array queries
- Meerdere rollen per user mogelijk

---

## Stap 1: TypeScript Types Aanpassen

### 1.1 `lib/types.ts`

**Huidig:**

```typescript
role: 'admin' | 'organisator' | 'guide' | 'pilgrim';
```

**Nieuw:**

```typescript
role: ('admin' | 'organisator' | 'guide' | 'pilgrim')[]
```

**Impact:** Alle interfaces die `User` gebruiken moeten worden aangepast.

---

## Stap 2: Helper Functies Toevoegen

### 2.1 Nieuwe helper functies in `lib/authUtils.ts` of nieuwe file `lib/roleUtils.ts`

```typescript
/**
 * Check if user has a specific role (array contains role)
 */
export function hasRole(userRole: string[], requiredRole: string): boolean {
  return userRole?.includes(requiredRole) ?? false;
}

/**
 * Check if user has any of the required roles
 */
export function hasAnyRole(userRole: string[], requiredRoles: string[]): boolean {
  if (!userRole || userRole.length === 0) return false;
  return requiredRoles.some((role) => userRole.includes(role));
}

/**
 * Check if user has all of the required roles
 */
export function hasAllRoles(userRole: string[], requiredRoles: string[]): boolean {
  if (!userRole || userRole.length === 0) return false;
  return requiredRoles.every((role) => userRole.includes(role));
}

/**
 * Get primary role (first role in array, or fallback)
 */
export function getPrimaryRole(userRole: string[]): string | null {
  return userRole?.[0] ?? null;
}

/**
 * Check if user has exactly one role
 */
export function hasSingleRole(userRole: string[]): boolean {
  return userRole?.length === 1;
}
```

---

## Stap 3: Code Aanpassingen per Bestand

### 3.1 `lib/authUtils.ts`

**Functie: `checkUserRole()`**

- **Huidig:** `if (dbUser.role !== requiredRole)`
- **Nieuw:** `if (!hasRole(dbUser.role, requiredRole))`

**Functie: `redirectToRoleDashboard()`**

- **Huidig:** `switch (dbUser.role)`
- **Nieuw:** Gebruik `getPrimaryRole()` of check met `hasRole()`

### 3.2 `lib/database.ts`

**Zoek alle plaatsen waar `role` wordt gebruikt:**

- `.eq('role', 'organisator')` → `.contains('role', ['organisator'])` of `.overlaps('role', ['organisator'])`
- `role: 'organisator' as const` → `role: ['organisator'] as const`
- `role: 'guide' as const` → `role: ['guide'] as const`
- `role: 'pilgrim'` → `role: ['pilgrim']`

**Specifieke functies:**

- `organisatorService.getAll()` - `.eq('role', 'organisator')` aanpassen
- `organisatorService.getActiveCount()` - `.eq('role', 'organisator')` aanpassen
- `organisatorService.createWithUser()` - `role: 'organisator'` → `role: ['organisator']`
- `guideService.createWithUser()` - `role: 'guide'` → `role: ['guide']`
- `pilgrimService.createWithUser()` - `role: 'pilgrim'` → `role: ['pilgrim']`
- `userService.getActiveCountByRole()` - Query aanpassen voor array

### 3.3 `app/dashboard/page.tsx`

**Switch statement:**

- **Huidig:** `switch (dbUser.role)`
- **Nieuw:** Gebruik `getPrimaryRole(dbUser.role)` of check met `hasRole()`

### 3.4 `app/dashboard/admin/page.tsx`

**Role check:**

- **Huidig:** `switch (dbUser.role)`
- **Nieuw:** Gebruik `hasRole()` helper

### 3.5 `app/api/admin/metrics/route.ts`

**Queries:**

- `.eq('role', 'organisator')` → `.contains('role', ['organisator'])`
- `.eq('role', 'pilgrim')` → `.contains('role', ['pilgrim'])`
- `.eq('role', 'guide')` → `.contains('role', ['guide'])`

**Role check:**

- `dbUser.role !== 'admin'` → `!hasRole(dbUser.role, 'admin')`

### 3.6 `app/api/admin/users/route.ts`

**Role check:**

- `dbUser.role !== 'admin'` → `!hasRole(dbUser.role, 'admin')`

**Filtering:**

- `user.role === 'guide'` → `hasRole(user.role, 'guide')`

### 3.7 `app/api/users/[id]/route.ts`

**Role checks:**

- `if (role === 'pilgrim')` → `if (hasRole(role, 'pilgrim'))`
- `else if (role === 'guide')` → `else if (hasRole(role, 'guide'))`

### 3.8 `app/api/trips/route.ts`

**Role check:**

- `dbUser.role !== 'organisator' && dbUser.role !== 'admin'`
- **Nieuw:** `!hasAnyRole(dbUser.role, ['organisator', 'admin'])`

### 3.9 `app/api/users/[id]/guide-trips/route.ts`

**Role check:**

- `user.role !== 'guide'` → `!hasRole(user.role, 'guide')`

### 3.10 `app/api/users/[id]/group-guide/route.ts`

**Role check:**

- `user.role !== 'pilgrim'` → `!hasRole(user.role, 'pilgrim')`

### 3.11 `app/api/organisatoren/[id]/route.ts`

**Queries:**

- `.eq('role', 'organisator')` → `.contains('role', ['organisator'])`

### 3.12 `app/api/organisaties/[id]/route.ts`

**Queries:**

- `.eq('role', 'organisator')` → `.contains('role', ['organisator'])`

### 3.13 `app/api/auth/create-admin/route.ts`

**Role assignment:**

- `role: 'admin'` → `role: ['admin']`

### 3.14 `app/api/import/pilgrims/route.ts`

**Role assignment:**

- `role: 'pilgrim'` → `role: ['pilgrim']`

### 3.15 `app/dashboard/organisator/reizen/[id]/groepen/[groupId]/page.tsx`

**Role check:**

- `userData.role !== 'organisator'` → `!hasRole(userData.role, 'organisator')`

### 3.16 `app/dashboard/admin/organisaties/page.tsx`

**Role check:**

- `userData?.role !== 'admin'` → `!hasRole(userData?.role, 'admin')`

### 3.17 `app/dashboard/admin/gebruikers/[id]/page.tsx`

**Role checks:**

- `data.role === 'pilgrim'` → `hasRole(data.role, 'pilgrim')`
- `data.role === 'guide'` → `hasRole(data.role, 'guide')`
- `user.role === 'organisator'` → `hasRole(user.role, 'organisator')`
- `user.role === 'admin'` → `hasRole(user.role, 'admin')`
- `user.role !== 'admin' && user.role !== 'organisator'` → `!hasAnyRole(user.role, ['admin', 'organisator'])`
- `user.role === 'guide'` → `hasRole(user.role, 'guide')`

### 3.18 `app/dashboard/organisator/page.tsx`

**Role check:**

- `checkUserRole('organisator')` - Deze functie moet worden aangepast (zie 3.1)

---

## Stap 4: Database Query Aanpassingen

### 4.1 Supabase Query Patterns

**Huidig:**

```typescript
.eq('role', 'admin')
```

**Nieuw (optie 1 - contains):**

```typescript
.contains('role', ['admin'])
```

**Nieuw (optie 2 - overlaps):**

```typescript
.overlaps('role', ['admin'])
```

**Verschil:**

- `.contains()`: Array bevat alle waarden (AND)
- `.overlaps()`: Array overlapt met waarden (OR)

**Voor role checks gebruiken we `.contains()` of `.overlaps()`:**

- Single role check: `.contains('role', ['admin'])` of `.overlaps('role', ['admin'])`
- Multiple roles (OR): `.overlaps('role', ['admin', 'organisator'])`
- Multiple roles (AND): `.contains('role', ['admin', 'organisator'])`

---

## Stap 5: Test Plan

### 5.1 TypeScript Compilatie

```bash
pnpm exec tsc --noEmit
```

### 5.2 Functionaliteit Tests

- [ ] Login werkt voor alle rollen
- [ ] Dashboard routing werkt (admin, organisator, guide, pilgrim)
- [ ] Role-based access control werkt
- [ ] User creation werkt (organisator, guide, pilgrim)
- [ ] Admin metrics tonen correcte aantallen
- [ ] API routes respecteren role checks
- [ ] Database queries werken met array

### 5.3 Edge Cases

- [ ] User met meerdere rollen (na migratie)
- [ ] User met lege role array (mag niet voorkomen)
- [ ] User met null role (mag niet voorkomen)

---

## Stap 6: Volgorde van Uitvoering

1. ✅ **Stap C.1**: Analyse (GEDAAN)
2. ⏳ **Stap 1**: TypeScript types aanpassen
3. ⏳ **Stap 2**: Helper functies toevoegen
4. ⏳ **Stap 3**: Code aanpassingen per bestand (in volgorde)
5. ⏳ **Stap 4**: Database queries aanpassen
6. ⏳ **Stap 5**: Testen
7. ⏳ **Stap C.2**: Database migratie uitvoeren
8. ⏳ **Stap C.3**: Verificatie

---

## Belangrijke Notities

1. **Breaking Change**: Dit is een breaking change - alle code die `role` gebruikt moet worden aangepast
2. **Backward Compatibility**: Na migratie zijn alle bestaande users arrays met 1 element: `['organisator']`
3. **Primary Role**: Voor routing gebruiken we de eerste rol in de array als "primary role"
4. **Multiple Roles**: In eerste instantie zullen users nog maar 1 rol hebben, maar het systeem is klaar voor meerdere rollen
5. **Database Queries**: Supabase ondersteunt array queries met `.contains()` en `.overlaps()`

---

## Rollback Plan

Als er problemen zijn na de migratie:

1. Database rollback: `fase-c-migrate-role-to-array.sql` bevat rollback script
2. Code rollback: Git revert naar vorige commit
3. Backup restore: Gebruik backup van voor Fase C
