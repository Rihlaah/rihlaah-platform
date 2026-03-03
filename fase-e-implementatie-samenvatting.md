# Fase E Implementatie - Samenvatting

## ✅ Voltooide Stappen

### Stap E.1: Analyse ✅

- SQL script gemaakt: `fase-e-1-analyze-delete-logic.sql`
- Geïdentificeerd waar `auth.users` wordt verwijderd in de codebase

### Stap E.2: Cleanup Functie ✅

- SQL script gemaakt: `fase-e-2-create-cleanup-function.sql`
- Functie `cleanup_specific_orphan_auth_user(p_auth_user_id UUID)` aangemaakt
- Checkt alleen de specifieke `auth_user_id` die wordt verwijderd
- Verwijdert alleen als niet meer in gebruik EN geen admin account

### Stap E.3: Trigger ✅

- SQL script gemaakt: `fase-e-3-create-trigger.sql`
- Trigger `after_delete_cleanup_specific_auth_user` aangemaakt
- Roept automatisch cleanup aan na delete op `public.users`

### Stap E.4: Backend Code Aangepast ✅

De volgende bestanden zijn aangepast om **niet langer direct** `auth.users` te verwijderen:

1. ✅ `app/api/users/[id]/route.ts` - DELETE handler
2. ✅ `app/api/pilgrims/[id]/route.ts` - DELETE handler
3. ✅ `app/api/guides/[id]/route.ts` - DELETE handler
4. ✅ `app/api/organisatoren/[id]/route.ts` - DELETE handler
5. ✅ `app/api/organisaties/[id]/route.ts` - DELETE handler
6. ✅ `lib/database.ts` - `userService.delete()` en `organisatorService.delete()`

**Niet aangepast** (rollback/cleanup scenario's - blijven zoals ze zijn):

- `app/api/auth/create-admin/route.ts` - rollback bij admin creation failure
- `app/api/import/pilgrims/route.ts` - rollback bij import failure
- `app/api/auth/delete-user/route.ts` - expliciete auth user delete route (admin tool)

## 📋 Volgende Stappen

### 1. Database Scripts Uitvoeren

Voer de volgende SQL scripts uit in Supabase SQL Editor (in volgorde):

1. **`fase-e-2-create-cleanup-function.sql`**
   - Maakt de cleanup functie aan
   - Verificatie: Check of functie bestaat

2. **`fase-e-3-create-trigger.sql`**
   - Maakt de trigger aan
   - Verificatie: Check of trigger bestaat

### 2. Testen

Test de volgende scenario's:

1. **Single-org delete**: Verwijder een pelgrim/guide/user in één organisatie
   - ✅ `public.users` record wordt verwijderd
   - ✅ `auth.users` record wordt verwijderd (via trigger)
   - ✅ Storage files worden verwijderd

2. **Multi-org delete**: Verwijder een pelgrim in org A, terwijl dezelfde persoon nog in org B zit
   - ✅ `public.users` (org A) wordt verwijderd
   - ✅ `public.pilgrims` (org A) wordt verwijderd
   - ✅ `auth.users` blijft bestaan (want nog koppeling in org B)
   - ✅ Login in org B blijft werken

3. **Admin account**: Verwijder een user met admin role
   - ✅ `public.users` record wordt verwijderd
   - ✅ `auth.users` record blijft bestaan (admin protection)

## 🔍 Verificatie Queries

```sql
-- Check of cleanup functie bestaat
SELECT proname, pg_get_function_arguments(oid)
FROM pg_proc
WHERE proname = 'cleanup_specific_orphan_auth_user';

-- Check of trigger bestaat
SELECT trigger_name, event_manipulation, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'after_delete_cleanup_specific_auth_user';

-- Test cleanup functie (met dummy UUID)
SELECT public.cleanup_specific_orphan_auth_user('00000000-0000-0000-0000-000000000000'::UUID);
-- Moet FALSE teruggeven (niet orphaned)
```

## ⚠️ Belangrijke Notities

1. **Trigger werkt alleen op `public.users`**:
   - Als je direct `public.pilgrims` of `public.guides` verwijdert (zonder `public.users`), wordt de trigger niet aangeroepen
   - Dit is OK, want in de API routes verwijderen we altijd eerst `public.users` (of via cascade)

2. **Admin accounts worden beschermd**:
   - De cleanup functie checkt of een account een admin is
   - Admin accounts worden nooit automatisch verwijderd

3. **Multi-org support**:
   - De cleanup functie checkt of een `auth_user_id` nog ergens wordt gebruikt
   - Als er nog koppelingen zijn in andere organisaties, blijft `auth.users` bestaan
