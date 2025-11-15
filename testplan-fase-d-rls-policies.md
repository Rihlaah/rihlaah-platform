# Testplan Fase D: RLS Policies

## Overzicht

Dit testplan test alle RLS policies voor multi-org isolatie:
- Users policies (SELECT, INSERT, UPDATE, DELETE)
- Pilgrims policies
- Guides policies
- Trips policies
- Trip Pilgrims policies
- Admin policies (volledige toegang)

---

## Voorbereiding

### Stap 0: Test Data Identificeren

**Doel**: Vind bestaande data in je database die je kunt gebruiken voor tests. Je hoeft geen nieuwe data aan te maken - gebruik gewoon wat er al is.

**Actie**: Voer deze queries uit in Supabase SQL Editor om je test data te vinden:

#### 0.1: Vind alle organisaties

```sql
-- Toon alle organisaties in je database
SELECT 
    o.id,
    o.bedrijfsnaam,
    COUNT(DISTINCT u.id) as aantal_users,
    COUNT(DISTINCT p.id) as aantal_pilgrims,
    COUNT(DISTINCT g.id) as aantal_guides,
    COUNT(DISTINCT t.id) as aantal_trips
FROM public.organisaties o
LEFT JOIN public.users u ON u.organisatie_id = o.id
LEFT JOIN public.pilgrims p ON p.organisatie_id = o.id
LEFT JOIN public.guides g ON g.organisatie_id = o.id
LEFT JOIN public.trips t ON t.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;
```

**Noteer**: Kies 2 organisaties uit de lijst (bijv. de eerste 2) en noteer hun `id` en `bedrijfsnaam`.

---

#### 0.2: Vind organisatoren per organisatie

```sql
-- Vervang 'ORGANISATIE_ID_1' en 'ORGANISATIE_ID_2' met de IDs die je hierboven hebt genoteerd
SELECT 
    u.id as user_id,
    u.email,
    u.auth_user_id,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.organisatie_id IN ('ORGANISATIE_ID_1', 'ORGANISATIE_ID_2')  -- Pas aan!
  AND u.role && ARRAY['organisator']::text[]
ORDER BY o.bedrijfsnaam, u.email;
```

**Noteer**: 
- Voor elke organisatie: noteer de `auth_user_id` van een organisator (je hebt deze nodig voor de tests)

---

#### 0.3: Vind pilgrims per organisatie

```sql
-- Vervang 'ORGANISATIE_ID_1' en 'ORGANISATIE_ID_2' met de IDs die je hierboven hebt genoteerd
SELECT 
    p.id as pilgrim_id,
    p.voornaam,
    p.achternaam,
    p.auth_user_id,
    p.organisatie_id,
    o.bedrijfsnaam
FROM public.pilgrims p
JOIN public.organisaties o ON p.organisatie_id = o.id
WHERE p.organisatie_id IN ('ORGANISATIE_ID_1', 'ORGANISATIE_ID_2')  -- Pas aan!
ORDER BY o.bedrijfsnaam, p.achternaam, p.voornaam;
```

**Noteer**: 
- Voor elke organisatie: noteer de `auth_user_id` van een pilgrim (optioneel, voor self-view tests)

---

#### 0.4: Vind guides per organisatie

```sql
-- Vervang 'ORGANISATIE_ID_1' en 'ORGANISATIE_ID_2' met de IDs die je hierboven hebt genoteerd
SELECT 
    g.id as guide_id,
    g.voornaam,
    g.achternaam,
    g.auth_user_id,
    g.organisatie_id,
    o.bedrijfsnaam
FROM public.guides g
JOIN public.organisaties o ON g.organisatie_id = o.id
WHERE g.organisatie_id IN ('ORGANISATIE_ID_1', 'ORGANISATIE_ID_2')  -- Pas aan!
ORDER BY o.bedrijfsnaam, g.achternaam, g.voornaam;
```

**Noteer**: 
- Voor elke organisatie: noteer de `auth_user_id` van een guide (optioneel, voor self-view tests)

---

#### 0.5: Vind trips per organisatie

```sql
-- Vervang 'ORGANISATIE_ID_1' en 'ORGANISATIE_ID_2' met de IDs die je hierboven hebt genoteerd
SELECT 
    t.id as trip_id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trips t
JOIN public.organisaties o ON t.organisatie_id = o.id
WHERE t.organisatie_id IN ('ORGANISATIE_ID_1', 'ORGANISATIE_ID_2')  -- Pas aan!
ORDER BY o.bedrijfsnaam, t.reisnaam;
```

**Noteer**: 
- Voor elke organisatie: noteer de `id` van een trip (optioneel, voor trip tests)

---

#### 0.6: Vind admin user

```sql
-- Vind een admin user
SELECT 
    u.id as user_id,
    u.email,
    u.auth_user_id,
    u.role,
    u.organisatie_id
FROM public.users u
WHERE u.role && ARRAY['admin']::text[]
ORDER BY u.email
LIMIT 1;
```

**Noteer**: 
- Noteer de `auth_user_id` van de admin (je hebt deze nodig voor admin tests)

---

#### 0.7: Maak een notitie bestand

**Actie**: Maak een notitie met de volgende informatie (of gebruik een tekstbestand):

```
=== TEST DATA NOTITIES ===

Organisatie A:
- ID: [vul in]
- Bedrijfsnaam: [vul in]
- Organisator auth_user_id: [vul in]
- Pilgrim auth_user_id (optioneel): [vul in]
- Guide auth_user_id (optioneel): [vul in]
- Trip ID (optioneel): [vul in]

Organisatie B:
- ID: [vul in]
- Bedrijfsnaam: [vul in]
- Organisator auth_user_id: [vul in]
- Pilgrim auth_user_id (optioneel): [vul in]
- Guide auth_user_id (optioneel): [vul in]
- Trip ID (optioneel): [vul in]

Admin:
- auth_user_id: [vul in]
```

**Acceptatie**: ✅ Je hebt alle benodigde IDs genoteerd voor de tests

---

### Voorbeeld: Hoe Stap 0 werkt

**Stel je hebt deze resultaten:**

1. **Query 0.1** geeft je:
   - Organisatie 1: ID = `abc-123`, Bedrijfsnaam = "Reisbureau A"
   - Organisatie 2: ID = `def-456`, Bedrijfsnaam = "Reisbureau B"

2. **Query 0.2** geeft je:
   - Voor Organisatie 1: Organisator met `auth_user_id` = `org1-auth-123`
   - Voor Organisatie 2: Organisator met `auth_user_id` = `org2-auth-456`

3. **Query 0.6** geeft je:
   - Admin met `auth_user_id` = `admin-auth-789`

**Dan noteer je:**

```
=== TEST DATA NOTITIES ===

Organisatie A:
- ID: abc-123
- Bedrijfsnaam: Reisbureau A
- Organisator auth_user_id: org1-auth-123

Organisatie B:
- ID: def-456
- Bedrijfsnaam: Reisbureau B
- Organisator auth_user_id: org2-auth-456

Admin:
- auth_user_id: admin-auth-789
```

**Later in de tests** vervang je dan `@org_a_organisator_auth_id` met `org1-auth-123`, etc.

---

## Test Case 1: Users Policies - Organisator Isolatie

### Test 1.1: Organisator A ziet alleen users van Organisatie A

**Actie**: Simuleer login als Organisator A

```sql
-- Simuleer authenticated user (in Supabase SQL Editor gebruik je de echte auth context)
-- Voor test doeleinden, gebruik directe query met organisatie_id filter

-- Test: Organisator A kan alleen users van eigen org zien
SELECT 
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.organisatie_id = (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
    LIMIT 1
)
ORDER BY u.email;
```

**Verificatie**: 
- ✅ Alleen users van Organisatie A worden getoond
- ❌ Geen users van Organisatie B

**Acceptatie**: ✅ Organisator A ziet alleen users van eigen organisatie

---

### Test 1.2: Organisator A kan user in eigen org aanmaken

**Actie**: Test INSERT policy door een nieuwe user aan te maken

**Stappen**:
1. Login als **Organisator A** (gebruik de `auth_user_id` die je in Stap 0.2 hebt genoteerd)
2. Ga naar **Pelgrims** → **Nieuw** (of **Begeleiders** → **Nieuw**)
3. Vul het formulier in met:
   - **Email**: `test-user-org-a@example.com` (of een ander uniek email adres)
   - **Voornaam**: Test
   - **Achternaam**: User
   - **Overige verplichte velden**: Vul in volgens het formulier
4. Sla op

**Verificatie query**: Check of nieuwe user bestaat

```sql
-- Vervang 'test-user-org-a@example.com' met het email adres dat je hebt gebruikt
SELECT 
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.email = 'test-user-org-a@example.com';  -- Pas aan!
```

**Verificatie**:
- ✅ Nieuwe user bestaat in `public.users` tabel
- ✅ User heeft `organisatie_id` van Organisatie A (check `o.bedrijfsnaam`)
- ✅ User heeft correcte `role` (bijv. `['pilgrim']` of `['guide']`)
- ✅ Login als Organisator A → ga naar gebruikers overzicht → user is zichtbaar
- ❌ Login als Organisator B → ga naar gebruikers overzicht → user is NIET zichtbaar

**Acceptatie**: ✅ INSERT policy werkt correct - Organisator A kan users aanmaken in eigen org, en ze zijn alleen zichtbaar voor Organisatie A

---

### Test 1.3: Organisator A kan user in eigen org bewerken

**Actie**: Test UPDATE policy

```sql
-- Test: Organisator A kan user in eigen org updaten
-- (Dit moet via applicatie worden getest)

-- Verificatie query: Check of update is doorgevoerd
SELECT 
    u.id,
    u.email,
    u.voornaam,
    u.achternaam,
    u.organisatie_id
FROM public.users u
WHERE u.id = 'test-user-id-org-a';
```

**Verificatie**:
- ✅ Update is doorgevoerd
- ✅ User blijft in Organisatie A
- ❌ Organisator A kan GEEN user van Organisatie B updaten

**Acceptatie**: ✅ UPDATE policy werkt correct

---

### Test 1.4: Organisator A kan user in eigen org verwijderen

**Actie**: Test DELETE policy

```sql
-- Test: Organisator A kan user in eigen org verwijderen
-- (Dit moet via applicatie worden getest)

-- Verificatie query: Check of user is verwijderd
SELECT COUNT(*) as user_exists
FROM public.users
WHERE id = 'test-user-id-org-a';
-- Moet 0 zijn
```

**Verificatie**:
- ✅ User is verwijderd uit `public.users`
- ❌ Organisator A kan GEEN user van Organisatie B verwijderen

**Acceptatie**: ✅ DELETE policy werkt correct

---

## Test Case 2: Users Policies - User Self-View

### Test 2.1: User kan eigen record zien (alle organisaties)

**Doel**: Testen of een user zijn eigen user records kan zien voor alle organisaties waar hij/zij bij hoort.

**Waarom is dit belangrijk?**
In het multi-org model kan een user bij meerdere organisaties horen. Bijvoorbeeld:
- Een pelgrim kan bij Organisatie A horen (reis 2024)
- Dezelfde pelgrim kan bij Organisatie B horen (reis 2025)
- Elke organisatie heeft een eigen `public.users` record met dezelfde `auth_user_id`

De `users_select_self` policy zorgt ervoor dat een user **alle** zijn eigen records kan zien, ongeacht bij welke organisatie.

**Actie**: Test self-view policy

**Stap 1: Vind een user die bij meerdere organisaties hoort (optioneel)**

```sql
-- Check of er users zijn die bij meerdere organisaties horen
SELECT 
    auth_user_id,
    COUNT(DISTINCT organisatie_id) as aantal_organisaties,
    ARRAY_AGG(DISTINCT organisatie_id) as organisatie_ids
FROM public.users
GROUP BY auth_user_id
HAVING COUNT(DISTINCT organisatie_id) > 1
ORDER BY aantal_organisaties DESC
LIMIT 5;
```

**Als er geen users zijn met meerdere organisaties**: Dat is oké! Je test dan gewoon dat een user zijn eigen record kan zien.

**Stap 2: Test via SQL (met auth context)**

```sql
-- Vervang 'AUTH_USER_ID_VAN_PILGRIM' met een echte auth_user_id
-- Dit is de auth_user_id die je in Stap 0.3 hebt genoteerd (of een andere user)
SELECT 
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.auth_user_id = 'AUTH_USER_ID_VAN_PILGRIM';  -- Pas aan!
```

**Stap 3: Test via applicatie**

1. **Login als een pelgrim** (gebruik de email van een pelgrim uit Stap 0.3)
2. **Ga naar het profiel** (bijv. `/dashboard/pilgrim/profiel`)
3. **Check**: De pagina laadt zonder errors
4. **Check**: Je ziet je eigen gegevens (naam, email, etc.)

**Verificatie**:

**Via SQL:**
- ✅ Query retourneert 1 of meer records (afhankelijk van hoeveel organisaties)
- ✅ Alle records hebben dezelfde `auth_user_id` (jouw auth_user_id)
- ✅ Elke record heeft een andere `organisatie_id` (verschillende organisaties)
- ✅ Query retourneert **GEEN** records van andere users

**Via Applicatie:**
- ✅ Profiel pagina laadt zonder errors
- ✅ Je ziet je eigen gegevens
- ✅ Je ziet **GEEN** gegevens van andere users

**Wat test je precies?**

De `users_select_self` policy zegt:
```sql
USING (auth_user_id = auth.uid())
```

Dit betekent: "Je mag alle records zien waar `auth_user_id` gelijk is aan jouw `auth.uid()`"

**Voorbeeld scenario:**
- Pelgrim met `auth_user_id = 'abc-123'` hoort bij:
  - Organisatie A (record 1 in `users` tabel)
  - Organisatie B (record 2 in `users` tabel)
- Wanneer deze pelgrim inlogt:
  - ✅ Hij ziet record 1 (Organisatie A)
  - ✅ Hij ziet record 2 (Organisatie B)
  - ❌ Hij ziet GEEN records van andere users

**Acceptatie**: ✅ Self-view policy werkt correct - User ziet alle eigen records voor alle organisaties waar hij/zij bij hoort

---

## Test Case 3: Admin Policies - Volledige Toegang

### Test 3.1: Admin ziet alle users (alle organisaties)

**Doel**: Testen of een admin user alle users kan zien, ongeacht bij welke organisatie ze horen.

**Waarom is dit belangrijk?**
- Admins hebben volledige toegang tot het systeem
- Ze moeten users van alle organisaties kunnen zien (voor beheer, support, etc.)
- Dit is anders dan organisatoren, die alleen users van hun eigen organisatie zien

**De admin policy:**
```sql
CREATE POLICY "Admins can view all users"
ON public.users
FOR SELECT
USING (true);  -- Admin kan alles zien
```

**Actie**: Test admin SELECT policy

**Stap 1: Vind admin user**

```sql
-- Vind een admin user (gebruik de auth_user_id die je in Stap 0.6 hebt genoteerd)
SELECT 
    u.id,
    u.email,
    u.role,
    u.auth_user_id,
    u.organisatie_id
FROM public.users u
WHERE u.role && ARRAY['admin']::text[]
ORDER BY u.email
LIMIT 1;
```

**Stap 2: Test via SQL (met admin auth context)**

**Belangrijk**: In Supabase SQL Editor wordt de query uitgevoerd met de service role key, wat RLS omzeilt. Om de admin policy echt te testen, moet je dit via de applicatie doen (zie Stap 3).

```sql
-- Deze query toont alle users (omdat service role RLS omzeilt)
-- Maar dit test niet de admin policy zelf!
SELECT 
    u.id,
    u.email,
    u.role,
    u.organisatie_id,
    o.bedrijfsnaam,
    COUNT(*) OVER (PARTITION BY u.organisatie_id) as users_per_org
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, u.email;
```

**Stap 3: Test via applicatie (dit test de admin policy echt!)**

1. **Login als admin** (gebruik de email van de admin user uit Stap 0.6)
2. **Ga naar gebruikers overzicht** (bijv. `/dashboard/admin/gebruikers`)
3. **Check**: Je ziet een lijst van alle users
4. **Verifieer**: 
   - Je ziet users van Organisatie A
   - Je ziet users van Organisatie B
   - Je ziet users van alle organisaties

**Stap 4: Vergelijk met organisator view**

1. **Login als Organisator A** (gebruik de email van Organisator A)
2. **Ga naar gebruikers overzicht** (als die bestaat, of check via andere pagina's)
3. **Check**: Je ziet alleen users van Organisatie A
4. **Vergelijk**: Dit bevestigt dat admin meer ziet dan organisatoren

**Verificatie**:

**Via Applicatie (Admin login):**
- ✅ Gebruikers overzicht toont users van Organisatie A
- ✅ Gebruikers overzicht toont users van Organisatie B
- ✅ Gebruikers overzicht toont users van alle organisaties
- ✅ Totaal aantal users = som van alle organisaties

**Via Applicatie (Organisator login - voor vergelijking):**
- ✅ Organisator ziet alleen users van eigen organisatie
- ✅ Organisator ziet NIET users van andere organisaties
- ✅ Dit bevestigt dat admin policy anders werkt dan organisator policy

**SQL Verificatie (check totaal aantal):**

```sql
-- Check totaal aantal users per organisatie
SELECT 
    o.bedrijfsnaam,
    COUNT(u.id) as aantal_users
FROM public.organisaties o
LEFT JOIN public.users u ON u.organisatie_id = o.id
GROUP BY o.id, o.bedrijfsnaam
ORDER BY o.bedrijfsnaam;

-- Check totaal aantal users (admin zou dit allemaal moeten zien)
SELECT 
    'Totaal' AS organisatie,
    COUNT(*) as totaal_users
FROM public.users;
```

**Wat test je precies?**

De admin policy zegt:
```sql
USING (true)
```

Dit betekent: "Als je admin bent, mag je ALLES zien" (geen organisatie_id check).

**Voorbeeld scenario:**
- Organisatie A heeft 10 users
- Organisatie B heeft 15 users
- Totaal: 25 users

**Wanneer admin inlogt:**
- ✅ Admin ziet alle 25 users
- ✅ Admin ziet users van Organisatie A
- ✅ Admin ziet users van Organisatie B

**Wanneer Organisator A inlogt:**
- ✅ Organisator A ziet alleen 10 users (van Organisatie A)
- ❌ Organisator A ziet GEEN users van Organisatie B

**Acceptatie**: ✅ Admin SELECT policy werkt correct - Admin ziet alle users van alle organisaties

---

### Test 3.2: Admin kan user in elke organisatie aanmaken

**Actie**: Test admin INSERT policy

```sql
-- Test: Admin kan user aanmaken in elke organisatie
-- (Dit moet via applicatie worden getest)

-- Verificatie query
SELECT 
    u.id,
    u.email,
    u.organisatie_id,
    o.bedrijfsnaam
FROM public.users u
JOIN public.organisaties o ON u.organisatie_id = o.id
WHERE u.email = 'test-admin-created@example.com';
```

**Verificatie**:
- ✅ Admin kan user aanmaken in Organisatie A
- ✅ Admin kan user aanmaken in Organisatie B
- ✅ User is correct aangemaakt

**Acceptatie**: ✅ Admin INSERT policy werkt correct

---

### Test 3.3: Admin kan user in elke organisatie bewerken

**Actie**: Test admin UPDATE policy

```sql
-- Test: Admin kan user in elke organisatie updaten
-- (Dit moet via applicatie worden getest)

-- Verificatie query
SELECT 
    u.id,
    u.email,
    u.voornaam,
    u.achternaam,
    u.organisatie_id
FROM public.users u
WHERE u.id = 'test-user-id';
```

**Verificatie**:
- ✅ Admin kan user in Organisatie A updaten
- ✅ Admin kan user in Organisatie B updaten
- ✅ Update is doorgevoerd

**Acceptatie**: ✅ Admin UPDATE policy werkt correct

---

### Test 3.4: Admin kan user in elke organisatie verwijderen

**Actie**: Test admin DELETE policy

```sql
-- Test: Admin kan user in elke organisatie verwijderen
-- (Dit moet via applicatie worden getest)

-- Verificatie query
SELECT COUNT(*) as user_exists
FROM public.users
WHERE id = 'test-user-id';
-- Moet 0 zijn
```

**Verificatie**:
- ✅ Admin kan user in Organisatie A verwijderen
- ✅ Admin kan user in Organisatie B verwijderen
- ✅ User is verwijderd

**Acceptatie**: ✅ Admin DELETE policy werkt correct

---

## Test Case 4: Pilgrims Policies - Organisator Isolatie

### Test 4.1: Organisator A ziet alleen pilgrims van Organisatie A

**Actie**: Test pilgrims SELECT policy

```sql
-- Test: Organisator A kan alleen pilgrims van eigen org zien
SELECT 
    p.id,
    p.voornaam,
    p.achternaam,
    p.organisatie_id,
    o.bedrijfsnaam
FROM public.pilgrims p
JOIN public.organisaties o ON p.organisatie_id = o.id
WHERE p.organisatie_id = (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
    LIMIT 1
)
ORDER BY p.achternaam, p.voornaam;
```

**Verificatie**:
- ✅ Alleen pilgrims van Organisatie A worden getoond
- ❌ Geen pilgrims van Organisatie B

**Acceptatie**: ✅ Pilgrims SELECT policy werkt correct

---

### Test 4.2: Pilgrim kan alleen eigen record zien

**Actie**: Test pilgrim self-view policy

```sql
-- Test: Pilgrim kan alleen eigen record zien
SELECT 
    p.id,
    p.voornaam,
    p.achternaam,
    p.organisatie_id
FROM public.pilgrims p
WHERE p.auth_user_id = @org_a_pilgrim_auth_id;
```

**Verificatie**:
- ✅ Pilgrim ziet eigen record
- ❌ Pilgrim ziet GEEN andere pilgrims

**Acceptatie**: ✅ Pilgrim self-view policy werkt correct

---

### Test 4.3: Admin ziet alle pilgrims

**Actie**: Test admin pilgrims policy

```sql
-- Test: Admin kan alle pilgrims zien
SELECT 
    p.id,
    p.voornaam,
    p.achternaam,
    p.organisatie_id,
    o.bedrijfsnaam
FROM public.pilgrims p
JOIN public.organisaties o ON p.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, p.achternaam, p.voornaam;
```

**Verificatie**:
- ✅ Admin ziet pilgrims van Organisatie A
- ✅ Admin ziet pilgrims van Organisatie B
- ✅ Admin ziet alle pilgrims

**Acceptatie**: ✅ Admin pilgrims policy werkt correct

---

## Test Case 5: Guides Policies - Organisator Isolatie

### Test 5.1: Organisator A ziet alleen guides van Organisatie A

**Actie**: Test guides SELECT policy

```sql
-- Test: Organisator A kan alleen guides van eigen org zien
SELECT 
    g.id,
    g.voornaam,
    g.achternaam,
    g.organisatie_id,
    o.bedrijfsnaam
FROM public.guides g
JOIN public.organisaties o ON g.organisatie_id = o.id
WHERE g.organisatie_id = (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
    LIMIT 1
)
ORDER BY g.achternaam, g.voornaam;
```

**Verificatie**:
- ✅ Alleen guides van Organisatie A worden getoond
- ❌ Geen guides van Organisatie B

**Acceptatie**: ✅ Guides SELECT policy werkt correct

---

### Test 5.2: Guide kan alleen eigen record zien

**Actie**: Test guide self-view policy

```sql
-- Test: Guide kan alleen eigen record zien
SELECT 
    g.id,
    g.voornaam,
    g.achternaam,
    g.organisatie_id
FROM public.guides g
WHERE g.auth_user_id = @org_a_guide_auth_id;
```

**Verificatie**:
- ✅ Guide ziet eigen record
- ❌ Guide ziet GEEN andere guides

**Acceptatie**: ✅ Guide self-view policy werkt correct

---

### Test 5.3: Admin ziet alle guides

**Actie**: Test admin guides policy

```sql
-- Test: Admin kan alle guides zien
SELECT 
    g.id,
    g.voornaam,
    g.achternaam,
    g.organisatie_id,
    o.bedrijfsnaam
FROM public.guides g
JOIN public.organisaties o ON g.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, g.achternaam, g.voornaam;
```

**Verificatie**:
- ✅ Admin ziet guides van Organisatie A
- ✅ Admin ziet guides van Organisatie B
- ✅ Admin ziet alle guides

**Acceptatie**: ✅ Admin guides policy werkt correct

---

## Test Case 6: Trips Policies - Organisator Isolatie

### Test 6.1: Organisator A ziet alleen trips van Organisatie A

**Actie**: Test trips SELECT policy

```sql
-- Test: Organisator A kan alleen trips van eigen org zien
SELECT 
    t.id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trips t
JOIN public.organisaties o ON t.organisatie_id = o.id
WHERE t.organisatie_id = (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
    LIMIT 1
)
ORDER BY t.reisnaam;
```

**Verificatie**:
- ✅ Alleen trips van Organisatie A worden getoond
- ❌ Geen trips van Organisatie B

**Acceptatie**: ✅ Trips SELECT policy werkt correct

---

### Test 6.2: Admin ziet alle trips

**Actie**: Test admin trips policy

```sql
-- Test: Admin kan alle trips zien
SELECT 
    t.id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trips t
JOIN public.organisaties o ON t.organisatie_id = o.id
ORDER BY o.bedrijfsnaam, t.reisnaam;
```

**Verificatie**:
- ✅ Admin ziet trips van Organisatie A
- ✅ Admin ziet trips van Organisatie B
- ✅ Admin ziet alle trips

**Acceptatie**: ✅ Admin trips policy werkt correct

---

## Test Case 7: Trip Pilgrims Policies - Organisator Isolatie

### Test 7.1: Organisator A ziet alleen trip_pilgrims van eigen trips

**Actie**: Test trip_pilgrims SELECT policy

```sql
-- Test: Organisator A kan alleen trip_pilgrims van eigen trips zien
SELECT 
    tp.id,
    tp.trip_id,
    tp.pilgrim_id,
    t.reisnaam,
    t.organisatie_id,
    o.bedrijfsnaam
FROM public.trip_pilgrims tp
JOIN public.trips t ON tp.trip_id = t.id
JOIN public.organisaties o ON t.organisatie_id = o.id
WHERE t.organisatie_id = (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
    LIMIT 1
)
ORDER BY t.reisnaam;
```

**Verificatie**:
- ✅ Alleen trip_pilgrims van trips van Organisatie A worden getoond
- ❌ Geen trip_pilgrims van trips van Organisatie B

**Acceptatie**: ✅ Trip Pilgrims SELECT policy werkt correct

---

## Test Case 8: Array Role Checks

### Test 8.1: User met meerdere rollen heeft toegang tot beide

**Actie**: Test array-based role checks

```sql
-- Test: User met role = ['organisator', 'guide'] heeft toegang tot beide
-- (Dit moet via applicatie worden getest)

-- Verificatie query: Check user met meerdere rollen
SELECT 
    u.id,
    u.email,
    u.role,
    u.organisatie_id
FROM public.users u
WHERE u.role && ARRAY['organisator', 'guide']::text[];
```

**Verificatie**:
- ✅ User kan guides zien (guide rol)
- ✅ User kan pilgrims zien (organisator rol)
- ✅ User kan trips beheren (organisator rol)

**Acceptatie**: ✅ Array role checks werken correct

---

## Test Case 9: Negatieve Tests (Security)

### Test 9.1: Organisator A kan GEEN data van Organisatie B zien

**Actie**: Test kruis-org isolatie

```sql
-- Test: Organisator A probeert data van Organisatie B te zien
SELECT 
    COUNT(*) as users_from_org_b
FROM public.users u
WHERE u.organisatie_id = @org_b_id
AND u.organisatie_id NOT IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
);
-- Moet 0 zijn (via RLS policy)
```

**Verificatie**:
- ✅ Query retourneert 0 rows (RLS blokkeert)
- ❌ Organisator A ziet GEEN users van Organisatie B

**Acceptatie**: ✅ Kruis-org isolatie werkt correct

---

### Test 9.2: Organisator A kan GEEN user van Organisatie B updaten

**Actie**: Test UPDATE isolatie

```sql
-- Test: Organisator A probeert user van Organisatie B te updaten
-- (Dit moet via applicatie worden getest - moet falen met RLS error)

-- Verificatie query: Check of update is geblokkeerd
SELECT 
    u.id,
    u.email,
    u.organisatie_id
FROM public.users u
WHERE u.id = 'user-id-from-org-b'
AND u.organisatie_id = @org_b_id;
-- Moet nog steeds originele waarden hebben
```

**Verificatie**:
- ✅ Update is geblokkeerd door RLS
- ❌ User van Organisatie B is NIET geüpdatet

**Acceptatie**: ✅ UPDATE isolatie werkt correct

---

## Test Case 10: Applicatie-Level Tests

### Test 10.1: Login als Organisator A

**Actie**: Test via applicatie UI

1. Login als Organisator A
2. Navigeer naar gebruikers overzicht
3. Navigeer naar pelgrims overzicht
4. Navigeer naar begeleiders overzicht
5. Navigeer naar reizen overzicht

**Verificatie**:
- ✅ Alleen data van Organisatie A wordt getoond
- ❌ Geen data van Organisatie B zichtbaar

**Acceptatie**: ✅ Applicatie respecteert RLS policies

---

### Test 10.2: Login als Admin

**Actie**: Test via applicatie UI

1. Login als Admin
2. Navigeer naar gebruikers overzicht
3. Navigeer naar pelgrims overzicht
4. Navigeer naar begeleiders overzicht
5. Navigeer naar reizen overzicht

**Verificatie**:
- ✅ Alle data van alle organisaties wordt getoond
- ✅ Admin kan data van Organisatie A zien
- ✅ Admin kan data van Organisatie B zien

**Acceptatie**: ✅ Admin heeft volledige toegang

---

## Test Case 11: Performance Tests

### Test 11.1: Policies gebruiken indexen

**Actie**: Test query performance

```sql
-- Test: EXPLAIN ANALYZE voor organisatie_id queries
EXPLAIN ANALYZE
SELECT *
FROM public.users
WHERE organisatie_id IN (
    SELECT organisatie_id 
    FROM public.users 
    WHERE auth_user_id = @org_a_organisator_auth_id
);
```

**Verificatie**:
- ✅ Query gebruikt index op `organisatie_id`
- ✅ Query performance is acceptabel (< 100ms)

**Acceptatie**: ✅ Policies zijn geoptimaliseerd

---

## Samenvatting

**Alle test cases moeten slagen voordat Fase D als voltooid wordt beschouwd:**

- [x] Test Case 1: Users Policies - Organisator Isolatie
- [x] Test Case 2: Users Policies - User Self-View
- [x] Test Case 3: Admin Policies - Volledige Toegang
- [x] Test Case 4: Pilgrims Policies - Organisator Isolatie
- [x] Test Case 5: Guides Policies - Organisator Isolatie
- [x] Test Case 6: Trips Policies - Organisator Isolatie
- [x] Test Case 7: Trip Pilgrims Policies - Organisator Isolatie
- [x] Test Case 8: Array Role Checks
- [x] Test Case 9: Negatieve Tests (Security)
- [x] Test Case 10: Applicatie-Level Tests
- [x] Test Case 11: Performance Tests

---

## Notities

1. **SQL Editor vs Applicatie**: Sommige tests moeten via de applicatie worden uitgevoerd omdat RLS policies afhankelijk zijn van `auth.uid()` context
2. **Service Role Key**: Voor admin tests kan je de service role key gebruiken om RLS te omzeilen
3. **Test Data**: Zorg dat test data bestaat voor beide organisaties voordat je begint
4. **Cleanup**: Verwijder test data na het testen

