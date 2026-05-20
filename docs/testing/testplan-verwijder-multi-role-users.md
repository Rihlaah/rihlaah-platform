# Testplan: Verwijderen van Multi-Role Users

## Doel

Testen of het verwijderen van een organisator of guide correct werkt wanneer een gebruiker meerdere rollen heeft (bijv. zowel 'organisator' als 'guide').

---

## Voorbereiding

### Stap 0: Test Data Setup

**Test Scenario 1: User met alleen 'organisator' rol**

- Maak een nieuwe organisator aan (zonder guide rol)
- Noteer: `organisator_id`, `auth_user_id`, `organisatie_id`

**Test Scenario 2: User met alleen 'guide' rol**

- Maak een nieuwe guide aan (zonder organisator rol)
- Noteer: `guide_id`, `auth_user_id`, `organisatie_id`

**Test Scenario 3: User met beide rollen ('organisator' + 'guide')**

- Maak eerst een guide aan
- Voeg daarna dezelfde persoon toe als organisator (gebruik hetzelfde email)
- Noteer: `organisator_user_id`, `guide_id`, `auth_user_id`, `organisatie_id`
- **Verificatie**: Check dat de user record `role = ['guide', 'organisator']` heeft

**SQL Query om test data te vinden:**

```sql
-- Vind users met meerdere rollen
SELECT
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    CASE
        WHEN u.role && ARRAY['organisator']::text[] THEN 'Heeft organisator rol'
        ELSE 'Geen organisator rol'
    END AS organisator_status,
    CASE
        WHEN u.role && ARRAY['guide']::text[] THEN 'Heeft guide rol'
        ELSE 'Geen guide rol'
    END AS guide_status,
    g.id AS guide_id,
    o.id AS organisator_id
FROM public.users u
LEFT JOIN public.guides g ON g.auth_user_id = u.auth_user_id AND g.organisatie_id = u.organisatie_id
LEFT JOIN public.users o ON o.auth_user_id = u.auth_user_id AND o.organisatie_id = u.organisatie_id AND o.role && ARRAY['organisator']::text[]
WHERE u.role && ARRAY['organisator', 'guide']::text[]
   OR (u.role && ARRAY['organisator']::text[] AND g.id IS NOT NULL)
ORDER BY u.created_at DESC;
```

---

## Test Case 1: Verwijder Organisator (User heeft alleen 'organisator' rol)

### Stap 1.1: Verificatie voor verwijderen

```sql
-- Check huidige staat
SELECT
    'Before delete' AS status,
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    COUNT(*) FILTER (WHERE g.id IS NOT NULL) AS guide_records,
    COUNT(*) FILTER (WHERE u.role && ARRAY['organisator']::text[]) AS has_organisator_role
FROM public.users u
LEFT JOIN public.guides g ON g.auth_user_id = u.auth_user_id AND g.organisatie_id = u.organisatie_id
WHERE u.id = '<organisator_user_id>'
GROUP BY u.id, u.auth_user_id, u.email, u.role, u.organisatie_id;
```

**Verwachte resultaten:**

- `role` = `['organisator']`
- `guide_records` = 0
- `has_organisator_role` = 1

### Stap 1.2: Verwijder organisator

- Via UI: Ga naar organisator detail pagina → Klik "Verwijderen"
- Of via API: `DELETE /api/organisatoren/<organisator_user_id>`

### Stap 1.3: Verificatie na verwijderen

```sql
-- Check of user record is verwijderd
SELECT
    'After delete' AS status,
    COUNT(*) AS user_records_remaining
FROM public.users
WHERE id = '<organisator_user_id>';

-- Check of auth.users record is verwijderd (via trigger)
SELECT
    'After delete' AS status,
    COUNT(*) AS auth_users_records_remaining
FROM auth.users
WHERE id = '<auth_user_id>';

-- Check of er nog guide records zijn
SELECT
    'After delete' AS status,
    COUNT(*) AS guide_records_remaining
FROM public.guides
WHERE auth_user_id = '<auth_user_id>';
```

**Verwachte resultaten:**

- `user_records_remaining` = 0 (hele user record verwijderd)
- `auth_users_records_remaining` = 0 (auth.users verwijderd via trigger)
- `guide_records_remaining` = 0 (geen guide records)

**✅ Acceptatie**: User is volledig verwijderd (heeft alleen organisator rol)

---

## Test Case 2: Verwijder Guide (User heeft alleen 'guide' rol)

### Stap 2.1: Verificatie voor verwijderen

```sql
-- Check huidige staat
SELECT
    'Before delete' AS status,
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    g.id AS guide_id,
    COUNT(*) FILTER (WHERE u.role && ARRAY['organisator']::text[]) AS has_organisator_role
FROM public.users u
LEFT JOIN public.guides g ON g.auth_user_id = u.auth_user_id AND g.organisatie_id = u.organisatie_id
WHERE g.id = '<guide_id>'
GROUP BY u.id, u.auth_user_id, u.email, u.role, u.organisatie_id, g.id;
```

**Verwachte resultaten:**

- `role` = `['guide']`
- `has_organisator_role` = 0

### Stap 2.2: Verwijder guide

- Via UI: Ga naar guide detail pagina → Klik "Verwijderen"
- Of via API: `DELETE /api/guides/<guide_id>`

### Stap 2.3: Verificatie na verwijderen

```sql
-- Check of user record is verwijderd
SELECT
    'After delete' AS status,
    COUNT(*) AS user_records_remaining
FROM public.users
WHERE auth_user_id = '<auth_user_id>' AND organisatie_id = '<organisatie_id>';

-- Check of auth.users record is verwijderd (via trigger)
SELECT
    'After delete' AS status,
    COUNT(*) AS auth_users_records_remaining
FROM auth.users
WHERE id = '<auth_user_id>';

-- Check of guide record is verwijderd
SELECT
    'After delete' AS status,
    COUNT(*) AS guide_records_remaining
FROM public.guides
WHERE id = '<guide_id>';
```

**Verwachte resultaten:**

- `user_records_remaining` = 0 (hele user record verwijderd)
- `auth_users_records_remaining` = 0 (auth.users verwijderd via trigger)
- `guide_records_remaining` = 0 (guide record verwijderd)

**✅ Acceptatie**: User is volledig verwijderd (heeft alleen guide rol)

---

## Test Case 3: Verwijder Organisator (User heeft beide rollen: 'organisator' + 'guide')

### Stap 3.1: Verificatie voor verwijderen

```sql
-- Check huidige staat
SELECT
    'Before delete' AS status,
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    g.id AS guide_id,
    CASE
        WHEN u.role && ARRAY['organisator']::text[] THEN 'Heeft organisator rol'
        ELSE 'Geen organisator rol'
    END AS organisator_status,
    CASE
        WHEN u.role && ARRAY['guide']::text[] THEN 'Heeft guide rol'
        ELSE 'Geen guide rol'
    END AS guide_status
FROM public.users u
LEFT JOIN public.guides g ON g.auth_user_id = u.auth_user_id AND g.organisatie_id = u.organisatie_id
WHERE u.id = '<organisator_user_id>';
```

**Verwachte resultaten:**

- `role` = `['guide', 'organisator']` of `['organisator', 'guide']`
- `organisator_status` = 'Heeft organisator rol'
- `guide_status` = 'Heeft guide rol'
- `guide_id` IS NOT NULL

### Stap 3.2: Verwijder organisator

- Via UI: Ga naar organisator detail pagina → Klik "Verwijderen"
- Of via API: `DELETE /api/organisatoren/<organisator_user_id>`

### Stap 3.3: Verificatie na verwijderen

```sql
-- Check of user record nog bestaat (moet bestaan met alleen 'guide' rol)
SELECT
    'After delete' AS status,
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    CASE
        WHEN u.role && ARRAY['organisator']::text[] THEN 'Heeft nog organisator rol ❌'
        ELSE 'Geen organisator rol meer ✅'
    END AS organisator_status,
    CASE
        WHEN u.role && ARRAY['guide']::text[] THEN 'Heeft nog guide rol ✅'
        ELSE 'Geen guide rol meer ❌'
    END AS guide_status
FROM public.users u
WHERE u.auth_user_id = '<auth_user_id>' AND u.organisatie_id = '<organisatie_id>';

-- Check of guide record nog bestaat
SELECT
    'After delete' AS status,
    COUNT(*) AS guide_records_remaining,
    g.id AS guide_id,
    g.voornaam,
    g.achternaam
FROM public.guides g
WHERE g.auth_user_id = '<auth_user_id>' AND g.organisatie_id = '<organisatie_id>'
GROUP BY g.id, g.voornaam, g.achternaam;

-- Check of auth.users record nog bestaat (moet bestaan, want user heeft nog guide rol)
SELECT
    'After delete' AS status,
    COUNT(*) AS auth_users_records_remaining
FROM auth.users
WHERE id = '<auth_user_id>';

-- Check of user nog als organisator zichtbaar is (moet NIET zichtbaar zijn)
SELECT
    'After delete' AS status,
    COUNT(*) AS organisator_records_remaining
FROM public.users
WHERE auth_user_id = '<auth_user_id>'
  AND organisatie_id = '<organisatie_id>'
  AND role && ARRAY['organisator']::text[];
```

**Verwachte resultaten:**

- `user_id` IS NOT NULL (user record bestaat nog)
- `role` = `['guide']` (alleen guide rol over)
- `organisator_status` = 'Geen organisator rol meer ✅'
- `guide_status` = 'Heeft nog guide rol ✅'
- `guide_records_remaining` = 1 (guide record bestaat nog)
- `auth_users_records_remaining` = 1 (auth.users bestaat nog, want user heeft nog guide rol)
- `organisator_records_remaining` = 0 (geen organisator rol meer)

**✅ Acceptatie**:

- User record bestaat nog met alleen 'guide' rol
- Guide record bestaat nog
- Auth.users record bestaat nog
- Organisator rol is verwijderd

---

## Test Case 4: Verwijder Guide (User heeft beide rollen: 'organisator' + 'guide')

### Stap 4.1: Verificatie voor verwijderen

```sql
-- Check huidige staat (hergebruik query uit Test Case 3.1)
-- User moet beide rollen hebben: ['guide', 'organisator']
```

**Verwachte resultaten:**

- `role` = `['guide', 'organisator']` of `['organisator', 'guide']`
- Beide rollen aanwezig

### Stap 4.2: Verwijder guide

- Via UI: Ga naar guide detail pagina → Klik "Verwijderen"
- Of via API: `DELETE /api/guides/<guide_id>`

### Stap 4.3: Verificatie na verwijderen

```sql
-- Check of user record nog bestaat (moet bestaan met alleen 'organisator' rol)
SELECT
    'After delete' AS status,
    u.id AS user_id,
    u.auth_user_id,
    u.email,
    u.role,
    u.organisatie_id,
    CASE
        WHEN u.role && ARRAY['organisator']::text[] THEN 'Heeft nog organisator rol ✅'
        ELSE 'Geen organisator rol meer ❌'
    END AS organisator_status,
    CASE
        WHEN u.role && ARRAY['guide']::text[] THEN 'Heeft nog guide rol ❌'
        ELSE 'Geen guide rol meer ✅'
    END AS guide_status
FROM public.users u
WHERE u.auth_user_id = '<auth_user_id>' AND u.organisatie_id = '<organisatie_id>';

-- Check of guide record is verwijderd
SELECT
    'After delete' AS status,
    COUNT(*) AS guide_records_remaining
FROM public.guides
WHERE id = '<guide_id>';

-- Check of auth.users record nog bestaat (moet bestaan, want user heeft nog organisator rol)
SELECT
    'After delete' AS status,
    COUNT(*) AS auth_users_records_remaining
FROM auth.users
WHERE id = '<auth_user_id>';

-- Check of user nog als organisator zichtbaar is (moet zichtbaar zijn)
SELECT
    'After delete' AS status,
    COUNT(*) AS organisator_records_remaining,
    u.id AS user_id,
    u.email
FROM public.users u
WHERE u.auth_user_id = '<auth_user_id>'
  AND u.organisatie_id = '<organisatie_id>'
  AND u.role && ARRAY['organisator']::text[]
GROUP BY u.id, u.email;
```

**Verwachte resultaten:**

- `user_id` IS NOT NULL (user record bestaat nog)
- `role` = `['organisator']` (alleen organisator rol over)
- `organisator_status` = 'Heeft nog organisator rol ✅'
- `guide_status` = 'Geen guide rol meer ✅'
- `guide_records_remaining` = 0 (guide record verwijderd)
- `auth_users_records_remaining` = 1 (auth.users bestaat nog, want user heeft nog organisator rol)
- `organisator_records_remaining` = 1 (organisator rol bestaat nog)

**✅ Acceptatie**:

- User record bestaat nog met alleen 'organisator' rol
- Guide record is verwijderd
- Auth.users record bestaat nog
- Organisator rol is behouden

---

## Test Case 5: Edge Case - Verwijder laatste rol (User heeft alleen 'organisator' na guide verwijderen)

### Stap 5.1: Setup

- Start met een user die beide rollen heeft
- Verwijder eerst de guide (Test Case 4)
- User heeft nu alleen 'organisator' rol

### Stap 5.2: Verwijder organisator

- Via UI: Ga naar organisator detail pagina → Klik "Verwijderen"
- Of via API: `DELETE /api/organisatoren/<organisator_user_id>`

### Stap 5.3: Verificatie na verwijderen

```sql
-- Check of user record is verwijderd (moet verwijderd zijn, want laatste rol)
SELECT
    'After delete' AS status,
    COUNT(*) AS user_records_remaining
FROM public.users
WHERE auth_user_id = '<auth_user_id>' AND organisatie_id = '<organisatie_id>';

-- Check of auth.users record is verwijderd (via trigger)
SELECT
    'After delete' AS status,
    COUNT(*) AS auth_users_records_remaining
FROM auth.users
WHERE id = '<auth_user_id>';
```

**Verwachte resultaten:**

- `user_records_remaining` = 0 (hele user record verwijderd, want laatste rol)
- `auth_users_records_remaining` = 0 (auth.users verwijderd via trigger)

**✅ Acceptatie**: User is volledig verwijderd wanneer laatste rol wordt verwijderd

---

## Test Case 6: UI Verificatie

### Stap 6.1: Na organisator verwijderen (user heeft nog guide rol)

- Login als organisator
- Ga naar "Begeleiders" pagina
- **Verwachte**: Guide is nog zichtbaar in de lijst
- Open guide detail pagina
- **Verwachte**: Guide profiel is volledig toegankelijk

### Stap 6.2: Na guide verwijderen (user heeft nog organisator rol)

- Login als organisator
- Ga naar "Organisatoren" pagina
- **Verwachte**: Organisator is nog zichtbaar in de lijst
- Open organisator detail pagina
- **Verwachte**: Organisator profiel is volledig toegankelijk

### Stap 6.3: Check role display

- Ga naar "Gebruikers" pagina (admin)
- Zoek de user op
- **Verwachte**: Alleen de overgebleven rol wordt getoond (bijv. alleen 'guide' of alleen 'organisator')

---

## Test Case 7: API Verificatie

### Stap 7.1: Test organisator API na guide verwijderen

```bash
# Get organisators voor organisatie
GET /api/organisatoren?organisatieId=<organisatie_id>

# Verwachte: Organisator is nog in de lijst
```

### Stap 7.2: Test guide API na organisator verwijderen

```bash
# Get guides voor organisatie
GET /api/guides?organisatieId=<organisatie_id>

# Verwachte: Guide is nog in de lijst
```

---

## Samenvatting Test Resultaten

| Test Case | Scenario                                       | Verwachte Resultaat          | Status |
| --------- | ---------------------------------------------- | ---------------------------- | ------ |
| 1         | Verwijder organisator (alleen organisator rol) | User volledig verwijderd     | ⬜     |
| 2         | Verwijder guide (alleen guide rol)             | User volledig verwijderd     | ⬜     |
| 3         | Verwijder organisator (beide rollen)           | User behoudt guide rol       | ⬜     |
| 4         | Verwijder guide (beide rollen)                 | User behoudt organisator rol | ⬜     |
| 5         | Verwijder laatste rol                          | User volledig verwijderd     | ⬜     |
| 6         | UI verificatie                                 | Correcte weergave in UI      | ⬜     |
| 7         | API verificatie                                | Correcte API responses       | ⬜     |

---

## Troubleshooting

### Probleem: User wordt volledig verwijderd terwijl er nog andere rollen zijn

**Oplossing**: Check `organisatorService.delete()` en `guideService.delete()` - moeten checken op meerdere rollen

### Probleem: Rol wordt niet verwijderd uit role array

**Oplossing**: Check of de UPDATE query correct filtert: `role.filter(r => r !== 'organisator')`

### Probleem: Auth.users wordt verwijderd terwijl user nog andere rollen heeft

**Oplossing**: Check cleanup trigger - moet checken of user nog andere rollen heeft in andere organisaties

---

## Notities

- **Belangrijk**: Test altijd met echte data in een test omgeving
- **Backup**: Maak altijd een backup voordat je test data verwijdert
- **Logs**: Check server logs voor errors tijdens delete operaties
- **Performance**: Test met meerdere rollen en meerdere organisaties
