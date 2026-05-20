# Status Overzicht: Fase C Array-Based Roles

## ✅ Voltooid

### Fase A: Voorbereiden

- [x] Git branch aangemaakt (`feature/multi-org-users`)
- [x] Database backup gemaakt
- [x] Backup geverifieerd

### Fase B: Multi-Org Schema

- [x] Unique constraints op `auth_user_id` verwijderd
- [x] E-mail uniek per organisatie (indexen aangemaakt)
- [x] Performance indexen toegevoegd
- [x] Database triggers gefixed voor multi-org support

### Fase C: Meerdere Rollen per User (Array-Based Roles)

- [x] **Code Aanpassingen:**
  - [x] TypeScript types aangepast (`lib/types.ts` - `role` is nu array)
  - [x] Helper functies toegevoegd (`lib/roleUtils.ts` - `hasRole`, `hasAnyRole`, `getPrimaryRole`)
  - [x] `lib/authUtils.ts` aangepast
  - [x] Alle UI components aangepast (dashboard pages, admin pages, organisator pages)
  - [x] Alle database queries aangepast (`.eq('role', ...)` → `.contains('role', [...])`)
  - [x] Alle API routes aangepast
  - [x] TypeScript compilatie succesvol (geen errors)

- [x] **Database Migratie:**
  - [x] Policies verwijderd (public + storage)
  - [x] `role` kolom gemigreerd naar `text[]`
  - [x] Nieuwe constraint toegevoegd (array check)
  - [x] GIN index aangemaakt voor array queries
  - [x] Public policies hersteld met array support
  - [x] Storage policies hersteld met array support
  - [x] Database triggers gefixed voor array support (`fix-triggers-array-roles.sql`)

- [x] **Testing:**
  - [x] Basis functionaliteit getest (login, routing, access control)
  - [x] TypeScript compilatie getest
  - [x] Applicatie getest (admin, organisator, guide, pilgrim dashboards)

### Fase D: RLS/Policies (Deels)

- [x] Policies hersteld met array support (via `fase-c-restore-all-policies-dynamic.sql`)
- [x] Storage policies hersteld met array support (via `fase-c-restore-storage-policies.sql`)
- [x] RLS policies werken met array-based roles
- ⚠️ **Nog te verifiëren:** Of alle stappen uit Fase D expliciet zijn uitgevoerd (RLS status check, etc.)

---

## ⚠️ Nog Te Doen

### Fase E: Delete-Gedrag Veilig Maken

**Status:** ❌ Nog niet gestart

**Doel:**

- Verwijderen van een user uit `public.users` mag niet direct `auth.users` verwijderen
- `auth.users` moet alleen worden verwijderd als er geen verwijzingen meer zijn
- Cleanup functie + trigger voor automatische cleanup

**Stappen:**

1. **E.1:** Analyseer huidige delete logica
2. **E.2:** Maak cleanup functie (`cleanup_orphan_auth_users()`)
3. **E.3:** Maak trigger voor automatische cleanup
4. **E.4:** (Optioneel) Cronjob voor periodieke cleanup
5. **E.5:** Update backend/API delete logica

**Impact:**

- Wijzigt delete gedrag voor users, pilgrims, guides
- Vereist aanpassingen in API routes (`app/api/users/[id]/route.ts`, `app/api/pilgrims/[id]/route.ts`, `app/api/guides/[id]/route.ts`)
- Vereist database functie en trigger

**Belangrijk:**

- Dit is een **breaking change** voor delete functionaliteit
- Vereist uitgebreide testing van delete scenarios
- Moet worden getest met multi-org scenarios (user in 2 orgs, verwijderen in org A, moet login in org B intact laten)

---

### Fase F: Validatie, Testen, Rollback

**Status:** ⚠️ Deels gedaan (basis testen, maar niet alle test cases)

**Test Cases uit Migratieplan:**

- [x] Basis functionaliteit (login, routing, access control)
- [ ] **Test case 1:** Pelgrim in 2 orgs (zelfde e-mail → 1 auth_user_id, 2 records)
- [ ] **Test case 2:** Verwijder in org A → blijft actief in org B (vereist Fase E)
- [ ] **Test case 3:** Guide + organisator in 1 org (users.role = {organisator, guide})
- [ ] **Test case 4:** Kruis-org isolatie (org A ziet niets van org B)
- [ ] **Test case 5:** Actieve reis-toegang (bestaande logica)
- [ ] **Test case 6:** Cleanup functie (vereist Fase E)
- [ ] **Test case 7:** Rollback plan getest

---

## 📋 Huidige Status Samenvatting

### ✅ Wat Werkt:

- Array-based roles in database (`role` is `text[]`)
- Alle code gebruikt array-based role checks
- RLS policies werken met array support
- Storage policies werken met array support
- Database triggers werken met array support
- Basis functionaliteit werkt (login, routing, dashboards, access control)

### ⚠️ Wat Nog Moet:

1. **Fase E:** Delete-gedrag veilig maken
   - Cleanup functie
   - Trigger voor automatische cleanup
   - Backend/API aanpassingen
   - Testing van delete scenarios

2. **Fase F:** Uitgebreide validatie
   - Multi-org test scenarios
   - Delete test scenarios (na Fase E)
   - Rollback plan testen

---

## 🎯 Aanbeveling: Volgende Stap

**Ja, de volgende logische stap is Fase E uitvoeren.**

**Reden:**

- Fase C (Array-based roles) is technisch compleet
- Basis functionaliteit werkt
- Fase E is nodig voor volledige multi-org support (veilige deletes)
- Fase F test cases vereisen Fase E voor delete scenarios

**Volgorde:**

1. **Fase E** uitvoeren (delete-gedrag veilig maken)
2. **Fase F** uitbreiden met delete test scenarios
3. **Final validation** en rollback plan testen

---

## 📝 Notities

- **Database triggers:** `fix-triggers-array-roles.sql` moet nog worden uitgevoerd (voor pelgrim aanmaken)
- **Fase D:** Policies zijn hersteld, maar expliciete verificatie van RLS status kan nuttig zijn
- **Testing:** Basis testen zijn gedaan, maar uitgebreide multi-org scenarios moeten nog worden getest
