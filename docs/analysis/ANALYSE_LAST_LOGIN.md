# Analyse: Waarom 'Laatste App Login' en 'Laatste Activiteit' niet worden bijgewerkt

## 📋 Samenvatting

De timestamps voor login-activiteit worden niet getoond omdat de meeste pelgrims **geen gekoppeld gebruikersaccount hebben** in de `public.users` tabel. Het mechanisme om `last_login` bij te werken bestaat en werkt correct, maar is alleen actief voor gebruikers die daadwerkelijk kunnen inloggen.

---

## 1. Huidige Situatie

### 1.1 Organisator View (`/dashboard/organisator/pelgrims/[id]`)

**UI Locatie:** Sectie "Toegang & appgebruik"

**Code (regel 1819-1820):**

```typescript
<p className="text-sm font-medium text-gray-700 mb-1">Laatste app login</p>
<p className="text-gray-900">{pilgrimUser?.last_login ? formatDateTime(pilgrimUser.last_login) : 'Geen'}</p>
```

**Databron:** De variabele `pilgrimUser` wordt opgehaald uit de `public.users` tabel (regels 112-130):

```typescript
// Load pilgrim user data (for last_login)
if (pilgrimData.auth_user_id && pilgrimData.organisatie_id) {
  const { data: pilgrimUserData } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', pilgrimData.auth_user_id)
    .eq('organisatie_id', pilgrimData.organisatie_id)
    .maybeSingle();

  setPilgrimUser(pilgrimUserData);
}
```

**Kolom gebruikt:** `public.users.last_login`

---

### 1.2 Admin View (`/dashboard/admin/gebruikers/[id]`)

**UI Locatie:** Sectie "Systeemgegevens"

**Code (regel 398-399):**

```typescript
<label className="block text-sm font-medium text-gray-500 mb-1">Laatste activiteit</label>
<p className="text-gray-900">{user.last_login ? formatDate(user.last_login) : 'Nog nooit ingelogd'}</p>
```

**Databron:** `userService.getByDatabaseId(userId)` haalt data rechtstreeks op uit `public.users`:

```typescript
const { data: userData } = await supabase
  .from('users')
  .select(`*, organisatie:organisaties(id, bedrijfsnaam)`)
  .eq('id', databaseId)
  .single();
```

**Kolom gebruikt:** `public.users.last_login`

---

## 2. Het Update Mechanisme

### 2.1 Database Functie

De `last_login` wordt bijgewerkt via een PostgreSQL functie:

```sql
CREATE OR REPLACE FUNCTION public.update_user_last_login(user_id UUID)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
    UPDATE public.users
    SET last_login = NOW()
    WHERE auth_user_id = user_id;
END;
$$;
```

**Kenmerken:**

- `SECURITY DEFINER`: Omzeilt RLS, draait met postgres rechten
- Update is gebaseerd op `auth_user_id`, niet op de `public.users.id`
- In multi-org setup: update ALLE `users` records met dezelfde `auth_user_id`

### 2.2 Frontend Aanroep

De functie `updateLastLogin()` in `lib/authUtils.ts` roept de database functie aan:

```typescript
export async function updateLastLogin(): Promise<void> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    console.warn('No user found to update last_login');
    return;
  }

  const { error } = await supabase.rpc('update_user_last_login', {
    user_id: user.id, // Dit is de auth.users.id (UUID)
  });
}
```

### 2.3 Waar wordt `updateLastLogin()` aangeroepen?

| Bestand                     | Regel(s)          | Context                 |
| --------------------------- | ----------------- | ----------------------- |
| `app/(auth)/login/page.tsx` | 91, 159, 307, 341 | Na succesvolle login    |
| `app/dashboard/page.tsx`    | 81, 112, 238      | Bij laden van dashboard |

---

## 3. De Oorzaak van het Probleem

### 3.1 Primaire Oorzaak: Ontbrekende `auth_user_id` bij Pelgrims

De code in de organisator view controleert eerst:

```typescript
if (pilgrimData.auth_user_id && pilgrimData.organisatie_id) {
  // ... laad pilgrimUser
}
```

**Probleem:** De meeste pelgrims hebben **geen `auth_user_id`** ingesteld. Dit gebeurt wanneer:

1. **Import via Excel/CSV** - Pelgrims worden geïmporteerd zonder Supabase Auth account
2. **Handmatig aangemaakt** - Pelgrim wordt aangemaakt zonder uitnodiging te versturen
3. **Account niet geactiveerd** - Uitnodiging verstuurd maar pelgrim heeft nog niet ingelogd

### 3.2 Keten van Afhankelijkheden

```
┌──────────────────────────────────────────────────────────────────┐
│                         auth.users                                │
│                    (Supabase Authentication)                      │
│  - id (UUID)                                                      │
│  - email                                                          │
│  - last_sign_in_at ← Supabase houdt dit automatisch bij           │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           │ auth_user_id
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                       public.users                                │
│  - id (eigen UUID)                                                │
│  - auth_user_id → koppeling naar auth.users                       │
│  - last_login ← wordt bijgewerkt via update_user_last_login()     │
│  - organisatie_id                                                 │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           │ auth_user_id (MOET overeenkomen)
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                       public.pilgrims                             │
│  - id (eigen UUID)                                                │
│  - auth_user_id → koppeling naar auth.users (VAAK LEEG!)          │
│  - organisatie_id                                                 │
│  - email, voornaam, achternaam, etc.                              │
└──────────────────────────────────────────────────────────────────┘
```

### 3.3 Wanneer werkt het WEL?

De `last_login` wordt correct bijgewerkt wanneer:

1. ✅ Pelgrim heeft een Supabase Auth account (`auth.users` record)
2. ✅ Pelgrim heeft een `public.users` record met correcte `auth_user_id`
3. ✅ Pelgrim heeft `auth_user_id` ingesteld in `public.pilgrims` tabel
4. ✅ Pelgrim logt daadwerkelijk in via de login pagina

---

## 4. Beschikbare Data

### 4.1 Supabase Auth (`auth.users`)

Supabase houdt automatisch `last_sign_in_at` bij voor elke login. Dit werkt onafhankelijk van onze applicatie logica.

**Opmerking:** Deze waarde is NIET beschikbaar via de normale Supabase client vanwege veiligheidsredenen. Het is alleen toegankelijk via de admin client.

### 4.2 Public Users Tabel

De `public.users` tabel bevat de `last_login` kolom die door onze applicatie wordt bijgewerkt:

```sql
-- Tabel structuur (database-schema.sql, regel 60-76)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    auth_user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id),
    email TEXT NOT NULL UNIQUE,
    last_activity TIMESTAMP WITH TIME ZONE,
    last_login TIMESTAMP WITH TIME ZONE,  -- ← Deze kolom
    -- ...
);
```

---

## 5. Conclusie

| View                                                 | Kolom                     | Probleem                                                    |
| ---------------------------------------------------- | ------------------------- | ----------------------------------------------------------- |
| Organisator (`/dashboard/organisator/pelgrims/[id]`) | `public.users.last_login` | Pelgrim heeft geen `auth_user_id` → geen `pilgrimUser` data |
| Admin (`/dashboard/admin/gebruikers/[id]`)           | `public.users.last_login` | Als gebruiker nooit heeft ingelogd, is `last_login` NULL    |

### Root Cause

**De `last_login` wordt niet bijgewerkt omdat:**

1. **Pelgrims zonder auth account** - Geen koppeling tussen `pilgrims.auth_user_id` en `users.auth_user_id`
2. **Geen synchronisatie** - Er is geen automatische synchronisatie van `auth.users.last_sign_in_at` naar `public.users.last_login` of `public.pilgrims`
3. **Design keuze** - De huidige architectuur vereist dat een pelgrim daadwerkelijk inlogt via de login flow om de `last_login` bij te werken

---

## 6. Oplossing: Database Trigger (GEÏMPLEMENTEERD)

### ✅ Gekozen oplossing: Synchroniseer auth.users.last_sign_in_at naar public.users

**Migratiebestand:** `supabase/migrations/20251218_sync_last_login_trigger.sql`

Deze oplossing voegt een PostgreSQL trigger toe die automatisch `public.users.last_login` bijwerkt zodra iemand inlogt via Supabase Auth.

#### Hoe het werkt:

```
┌─────────────────────────────────────────────────────────────────┐
│                    Gebruiker logt in                             │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│              Supabase Auth werkt auth.users bij                  │
│              (last_sign_in_at = NOW())                           │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           │ TRIGGER: on_auth_user_login
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│              Trigger functie draait automatisch                  │
│              handle_user_login_sync()                            │
└──────────────────────────┬──────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│              public.users.last_login wordt bijgewerkt            │
│              voor ALLE records met deze auth_user_id             │
└─────────────────────────────────────────────────────────────────┘
```

#### Kenmerken:

- **SECURITY DEFINER**: Draait met postgres rechten, omzeilt RLS
- **Multi-org support**: Update alle `public.users` records voor dezelfde auth gebruiker
- **Backfill**: Bestaande gebruikers worden bijgewerkt met hun huidige `last_sign_in_at`
- **Efficiënt**: Trigger vuren alleen wanneer `last_sign_in_at` daadwerkelijk verandert

### Alternatieve opties (niet gekozen):

#### Optie B: Toon "Geen account" i.p.v. "Geen" als auth_user_id ontbreekt

- Verbeter de UI om het verschil te tonen tussen:
  - "Geen account aangemaakt"
  - "Nooit ingelogd"
  - "Laatste login: [datum]"
- Complexiteit: Laag

#### Optie C: Valideer dat elke pelgrim een auth account krijgt

- Wijzig import/creatie logica om altijd een auth account te maken
- Complexiteit: Medium (kan leiden tot ongewenste uitnodigingsmails)

---

## 7. Migratie Toepassen

Om de fix te activeren, voer de migratie uit in Supabase:

```bash
# Via Supabase CLI
supabase db push

# Of handmatig in Supabase SQL Editor:
# Kopieer de inhoud van supabase/migrations/20251218_sync_last_login_trigger.sql
```

Na de migratie:

1. ✅ Bestaande gebruikers krijgen direct hun `last_login` bijgewerkt vanuit `auth.users.last_sign_in_at`
2. ✅ Nieuwe logins worden automatisch gesynchroniseerd
3. ✅ Admin en Organisator dashboards tonen de correcte "Laatste activiteit" / "Laatste app login"

---

## 8. Gerelateerde Bestanden

| Bestand                                                    | Functie                                                     |
| ---------------------------------------------------------- | ----------------------------------------------------------- |
| `supabase/migrations/20251218_sync_last_login_trigger.sql` | **Migratie met trigger (FIX)**                              |
| `app/dashboard/organisator/pelgrims/[id]/page.tsx`         | Organisator pelgrim profiel                                 |
| `app/dashboard/admin/gebruikers/[id]/page.tsx`             | Admin gebruiker profiel                                     |
| `lib/authUtils.ts`                                         | `updateLastLogin()` functie (nu backup, trigger is primair) |
| `lib/database.ts`                                          | `userService.getByDatabaseId()` en andere user services     |
| `database-schema.sql`                                      | Schema definitie met `last_login` kolom                     |
| `backup_schema_v1_payments_completed.sql`                  | Database functie `update_user_last_login()`                 |
