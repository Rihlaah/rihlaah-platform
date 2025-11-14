# Testplan Fase E: Veilige Delete Functionaliteit

## Doel
Testen dat de nieuwe delete functionaliteit correct werkt:
- ✅ Verwijderen in één organisatie heeft geen impact op andere organisaties
- ✅ `auth.users` wordt alleen verwijderd als er geen koppelingen meer zijn
- ✅ Admin accounts worden beschermd
- ✅ Storage cleanup werkt correct

---

## Voorbereiding

### Stap 0: Database Scripts Uitvoeren
Voer de volgende scripts uit in Supabase SQL Editor (in volgorde):

1. **`fase-e-2-create-cleanup-function.sql`**
   ```sql
   -- Verificatie na uitvoeren:
   SELECT proname, pg_get_function_arguments(oid) 
   FROM pg_proc 
   WHERE proname = 'cleanup_specific_orphan_auth_user';
   -- Moet 1 row teruggeven
   ```

2. **`fase-e-3-create-trigger.sql`**
   ```sql
   -- Verificatie na uitvoeren:
   SELECT trigger_name, event_manipulation, event_object_table
   FROM information_schema.triggers
   WHERE trigger_name = 'after_delete_cleanup_specific_auth_user';
   -- Moet 1 row teruggeven
   ```

### Stap 1: Test Data Voorbereiden

#### 1.1: Maak Test Organisaties
```sql
-- Check of je test organisaties hebt
SELECT id, naam FROM organisaties LIMIT 5;
-- Noteer 2 organisatie IDs voor multi-org test
```

#### 1.2: Maak Test Pelgrim in 2 Organisaties
```sql
-- Maak eerst auth user
-- (Dit moet via de applicatie, niet via SQL)

-- Na aanmaken, noteer:
-- - auth_user_id
-- - public.users ID voor org A
-- - public.users ID voor org B
-- - public.pilgrims ID voor org A
-- - public.pilgrims ID voor org B
```

**Via Applicatie:**
1. Log in als organisator van Organisatie A
2. Maak een nieuwe pelgrim aan (bijv. "Test Pelgrim Multi-Org")
3. Noteer de pelgrim ID en email
4. Log uit
5. Log in als organisator van Organisatie B
6. Maak dezelfde pelgrim aan met hetzelfde email adres
7. Noteer de pelgrim ID

**Verificatie Query:**
```sql
-- Check of pelgrim in beide organisaties bestaat
SELECT 
    p.id AS pilgrim_id,
    p.organisatie_id,
    p.email,
    p.auth_user_id,
    u.id AS user_id,
    o.bedrijfsnaam AS organisatie_naam
FROM pilgrims p
JOIN users u ON u.auth_user_id = p.auth_user_id AND u.organisatie_id = p.organisatie_id
JOIN organisaties o ON o.id = p.organisatie_id
WHERE p.email = 'test-pelgrim-email@example.com'
ORDER BY o.bedrijfsnaam;
-- Moet 2 rows teruggeven (één per organisatie)
```

---

## Test Case 1: Single-Org Delete - Pelgrim

### Doel
Testen dat verwijderen van een pelgrim in één organisatie correct werkt.

### Stappen

1. **Voorbereiding:**
   - Maak een test pelgrim in Organisatie A (alleen in org A, niet in andere orgs)
   - Noteer: `pilgrim_id`, `user_id`, `auth_user_id`, `email`

2. **Verificatie Voor Delete:**
   ```sql
   -- Check dat pelgrim bestaat
   SELECT id, email, auth_user_id FROM pilgrims WHERE id = 'pilgrim-id';
   
   -- Check dat user bestaat
   SELECT id, email, auth_user_id FROM users WHERE id = 'user-id';
   
   -- Check dat auth user bestaat
   SELECT id, email FROM auth.users WHERE id = 'auth-user-id';
   ```

3. **Delete Actie:**
   - Ga naar pelgrim detail pagina in applicatie
   - Klik op "Verwijderen" en bevestig

4. **Verificatie Na Delete:**
   ```sql
   -- Check dat pelgrim is verwijderd
   SELECT id FROM pilgrims WHERE id = 'pilgrim-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat user is verwijderd
   SELECT id FROM users WHERE id = 'user-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat auth user is verwijderd (via trigger)
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 0 rows teruggeven (trigger heeft cleanup gedaan)
   ```

5. **Check Logs:**
   - Check server logs voor: `"Auth user cleanup will be handled automatically by database trigger"`
   - Check dat er geen errors zijn

### ✅ Acceptatie Criteria
- [X] Pelgrim record is verwijderd uit `public.pilgrims`
- [X] User record is verwijderd uit `public.users`
- [X] Auth user record is verwijderd uit `auth.users` (via trigger)
- [X] Geen errors in logs
- [X] Storage files zijn verwijderd (indien aanwezig)

---

## Test Case 2: Multi-Org Delete - Pelgrim

### Doel
Testen dat verwijderen van een pelgrim in org A geen impact heeft op dezelfde persoon in org B.

### Stappen

1. **Voorbereiding:**
   - Gebruik de test pelgrim die in beide organisaties bestaat (van Stap 1.2)
   - Noteer: `auth_user_id`, `pilgrim_id_org_a`, `pilgrim_id_org_b`, `user_id_org_a`, `user_id_org_b`

2. **Verificatie Voor Delete:**
   ```sql
   -- Check dat pelgrim in beide organisaties bestaat
   SELECT 
       p.id AS pilgrim_id,
       p.organisatie_id,
       u.id AS user_id,
       o.bedrijfsnaam AS organisatie_naam
   FROM pilgrims p
   JOIN users u ON u.auth_user_id = p.auth_user_id AND u.organisatie_id = p.organisatie_id
   JOIN organisaties o ON o.id = p.organisatie_id
   WHERE p.auth_user_id = 'auth-user-id'
   ORDER BY o.bedrijfsnaam;
   -- Moet 2 rows teruggeven
   
   -- Check dat auth user bestaat
   SELECT id, email FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven
   ```

3. **Delete Actie (Org A):**
   - Log in als organisator van Organisatie A
   - Ga naar pelgrim detail pagina
   - Klik op "Verwijderen" en bevestig

4. **Verificatie Na Delete (Org A):**
   ```sql
   -- Check dat pelgrim in org A is verwijderd
   SELECT id FROM pilgrims WHERE id = 'pilgrim-id-org-a';
   -- Moet 0 rows teruggeven
   
   -- Check dat user in org A is verwijderd
   SELECT id FROM users WHERE id = 'user-id-org-a';
   -- Moet 0 rows teruggeven
   ```

5. **Verificatie Na Delete (Org B):**
   ```sql
   -- Check dat pelgrim in org B NOG STEEDS bestaat
   SELECT id, email FROM pilgrims WHERE id = 'pilgrim-id-org-b';
   -- Moet 1 row teruggeven
   
   -- Check dat user in org B NOG STEEDS bestaat
   SELECT id, email FROM users WHERE id = 'user-id-org-b';
   -- Moet 1 row teruggeven
   
   -- Check dat auth user NOG STEEDS bestaat (want nog koppeling in org B)
   SELECT id, email FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven (trigger heeft NIET verwijderd)
   ```

6. **Test Login (Org B):**
   - Log uit
   - Probeer in te loggen met het email adres van de pelgrim
   - ✅ Moet kunnen inloggen (want auth.users bestaat nog)
   - ✅ Moet dashboard van org B zien

7. **Delete Actie (Org B):**
   - Log in als organisator van Organisatie B
   - Ga naar pelgrim detail pagina
   - Klik op "Verwijderen" en bevestig

8. **Verificatie Na Delete (Org B):**
   ```sql
   -- Check dat pelgrim in org B is verwijderd
   SELECT id FROM pilgrims WHERE id = 'pilgrim-id-org-b';
   -- Moet 0 rows teruggeven
   
   -- Check dat user in org B is verwijderd
   SELECT id FROM users WHERE id = 'user-id-org-b';
   -- Moet 0 rows teruggeven
   
   -- Check dat auth user NU WEL is verwijderd (geen koppelingen meer)
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 0 rows teruggeven (trigger heeft NU WEL verwijderd)
   ```

9. **Test Login (Na beide deletes):**
   - Probeer in te loggen met het email adres
   - ❌ Moet NIET kunnen inloggen (want auth.users is verwijderd)

### ✅ Acceptatie Criteria
- [ ] Verwijderen in org A heeft geen impact op org B
- [ ] Auth user blijft bestaan na delete in org A (want nog koppeling in org B)
- [ ] Login in org B werkt nog na delete in org A
- [ ] Na delete in org B wordt auth user ook verwijderd (geen koppelingen meer)
- [ ] Login werkt niet meer na beide deletes

---

## Test Case 3: Single-Org Delete - Guide

### Doel
Testen dat verwijderen van een guide correct werkt.

### Stappen

1. **Voorbereiding:**
   - Maak een test guide in Organisatie A
   - Noteer: `guide_id`, `user_id`, `auth_user_id`, `email`

2. **Delete Actie:**
   - Ga naar guide detail pagina
   - Klik op "Verwijderen" en bevestig

3. **Verificatie:**
   ```sql
   -- Check dat guide is verwijderd
   SELECT id FROM guides WHERE id = 'guide-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat user is verwijderd
   SELECT id FROM users WHERE id = 'user-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat auth user is verwijderd
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 0 rows teruggeven
   ```

### ✅ Acceptatie Criteria
- [ ] Guide record is verwijderd
- [ ] User record is verwijderd
- [ ] Auth user record is verwijderd (via trigger)
- [ ] Storage files zijn verwijderd (indien aanwezig)

---

## Test Case 4: Multi-Org Delete - Guide

### Doel
Testen dat verwijderen van een guide in org A geen impact heeft op dezelfde persoon in org B.

### Stappen

1. **Voorbereiding:**
   - Maak een test guide in Organisatie A
   - Maak dezelfde guide aan in Organisatie B (zelfde email)
   - Noteer: `auth_user_id`, `guide_id_org_a`, `guide_id_org_b`, `user_id_org_a`, `user_id_org_b`

2. **Delete Actie (Org A):**
   - Verwijder guide in org A

3. **Verificatie:**
   ```sql
   -- Check dat guide in org A is verwijderd
   SELECT id FROM guides WHERE id = 'guide-id-org-a';
   -- Moet 0 rows teruggeven
   
   -- Check dat guide in org B NOG STEEDS bestaat
   SELECT id FROM guides WHERE id = 'guide-id-org-b';
   -- Moet 1 row teruggeven
   
   -- Check dat auth user NOG STEEDS bestaat
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven
   ```

4. **Delete Actie (Org B):**
   - Verwijder guide in org B

5. **Verificatie:**
   ```sql
   -- Check dat auth user NU WEL is verwijderd
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 0 rows teruggeven
   ```

### ✅ Acceptatie Criteria
- [ ] Verwijderen in org A heeft geen impact op org B
- [ ] Auth user blijft bestaan na delete in org A
- [ ] Na delete in org B wordt auth user ook verwijderd

---

## Test Case 5: Admin Account Protection

### Doel
Testen dat admin accounts niet automatisch worden verwijderd.

### Stappen

1. **Voorbereiding:**
   - Identificeer een admin user
   - Noteer: `user_id`, `auth_user_id`, `email`

2. **Verificatie Voor Delete:**
   ```sql
   -- Check dat user admin role heeft
   SELECT id, email, role FROM users WHERE id = 'user-id';
   -- role moet 'admin' bevatten
   
   -- Check dat auth user bestaat
   SELECT id, email FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven
   ```

3. **Probeer Delete (via applicatie):**
   - Probeer admin user te verwijderen via applicatie
   - ⚠️ Dit zou normaal gesproken niet mogelijk moeten zijn (access control)
   - Als het wel mogelijk is, voer delete uit

4. **Verificatie Na Delete (indien uitgevoerd):**
   ```sql
   -- Check dat user is verwijderd (indien delete was toegestaan)
   SELECT id FROM users WHERE id = 'user-id';
   -- Moet 0 rows teruggeven (indien delete was toegestaan)
   
   -- Check dat auth user NOG STEEDS bestaat (admin protection)
   SELECT id, email FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven (trigger heeft NIET verwijderd vanwege admin check)
   ```

5. **Test Cleanup Functie Direct:**
   ```sql
   -- Test cleanup functie direct met admin auth_user_id
   SELECT public.cleanup_specific_orphan_auth_user('auth-user-id'::UUID);
   -- Moet FALSE teruggeven (niet verwijderd vanwege admin check)
   
   -- Verifieer dat auth user nog steeds bestaat
   SELECT id FROM auth.users WHERE id = 'auth-user-id';
   -- Moet 1 row teruggeven
   ```

### ✅ Acceptatie Criteria
- [ ] Admin accounts worden niet automatisch verwijderd door trigger
- [ ] Cleanup functie retourneert FALSE voor admin accounts
- [ ] Auth user blijft bestaan na delete van public.users record (indien delete was toegestaan)

---

## Test Case 6: Organisatie Delete (Cascade)

### Doel
Testen dat verwijderen van een organisatie correct werkt met cascade deletes.

### Stappen

1. **Voorbereiding:**
   - Identificeer een test organisatie met organisatoren
   - Noteer: `organisatie_id`, aantal organisatoren, `auth_user_ids` van organisatoren

2. **Verificatie Voor Delete:**
   ```sql
   -- Check aantal organisatoren
   SELECT COUNT(*) FROM users 
   WHERE organisatie_id = 'organisatie-id' 
   AND role && ARRAY['organisator']::text[];
   -- Noteer aantal
   
   -- Check auth users
   SELECT id, email FROM auth.users 
   WHERE id IN (
       SELECT auth_user_id FROM users 
       WHERE organisatie_id = 'organisatie-id' 
       AND role && ARRAY['organisator']::text[]
   );
   -- Noteer aantal
   ```

3. **Delete Actie:**
   - Verwijder organisatie via applicatie (admin dashboard)

4. **Verificatie Na Delete:**
   ```sql
   -- Check dat organisatie is verwijderd
   SELECT id FROM organisaties WHERE id = 'organisatie-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat organisatoren zijn verwijderd (cascade)
   SELECT COUNT(*) FROM users 
   WHERE organisatie_id = 'organisatie-id';
   -- Moet 0 rows teruggeven
   
   -- Check dat auth users zijn verwijderd (via triggers)
   SELECT id FROM auth.users 
   WHERE id IN (
       -- Gebruik de genoteerde auth_user_ids
       'auth-user-id-1'::UUID,
       'auth-user-id-2'::UUID
       -- etc.
   );
   -- Moet 0 rows teruggeven (triggers hebben cleanup gedaan)
   ```

### ✅ Acceptatie Criteria
- [ ] Organisatie is verwijderd
- [ ] Organisatoren zijn verwijderd (cascade)
- [ ] Auth users zijn verwijderd (via triggers)
- [ ] Geen errors in logs

---

## Test Case 7: Edge Cases

### 7.1: Pelgrim zonder auth_user_id

**Stappen:**
1. Maak een pelgrim aan zonder auth account (indien mogelijk)
2. Probeer te verwijderen
3. Verifieer dat delete werkt zonder errors

### 7.2: User zonder koppeling aan pilgrims/guides

**Stappen:**
1. Maak een user aan die alleen in `public.users` zit (geen pilgrim/guide record)
2. Verwijder user
3. Verifieer dat auth user wordt verwijderd (via trigger)

### 7.3: Storage Cleanup

**Stappen:**
1. Maak een pelgrim aan met foto en documenten
2. Verwijder pelgrim
3. Verifieer dat:
   - Foto is verwijderd uit `pilgrim-photos` bucket
   - Documenten zijn verwijderd uit `pilgrim-documents` bucket
   - Note attachments zijn verwijderd uit `note-attachments` bucket

---

## Verificatie Queries

### Check Trigger Status
```sql
-- Check of trigger actief is
SELECT 
    trigger_name,
    event_manipulation,
    event_object_table,
    action_timing,
    action_statement
FROM information_schema.triggers
WHERE trigger_name = 'after_delete_cleanup_specific_auth_user';
```

### Check Cleanup Functie
```sql
-- Check functie definitie
SELECT 
    proname,
    pg_get_function_arguments(oid) AS arguments,
    pg_get_function_result(oid) AS return_type
FROM pg_proc
WHERE proname = 'cleanup_specific_orphan_auth_user';
```

### Test Cleanup Functie
```sql
-- Test met dummy UUID (moet FALSE teruggeven)
SELECT public.cleanup_specific_orphan_auth_user('00000000-0000-0000-0000-000000000000'::UUID);
```

### Check Orphaned Auth Users
```sql
-- Vind orphaned auth users (moeten automatisch worden opgeruimd)
SELECT 
    au.id,
    au.email,
    au.created_at
FROM auth.users au
WHERE au.id NOT IN (
    SELECT DISTINCT auth_user_id FROM public.users WHERE auth_user_id IS NOT NULL
    UNION
    SELECT DISTINCT auth_user_id FROM public.pilgrims WHERE auth_user_id IS NOT NULL
    UNION
    SELECT DISTINCT auth_user_id FROM public.guides WHERE auth_user_id IS NOT NULL
)
AND NOT EXISTS(
    SELECT 1 FROM auth.users 
    WHERE id = au.id 
    AND (raw_user_meta_data->>'role' = 'admin' OR email LIKE '%@admin.%')
);
-- Moet 0 rows teruggeven (alle orphaned users zijn opgeruimd)
```

---

## Troubleshooting

### Trigger wordt niet aangeroepen
- Check of trigger bestaat: `SELECT * FROM information_schema.triggers WHERE trigger_name = 'after_delete_cleanup_specific_auth_user';`
- Check of trigger op correcte tabel staat: `event_object_table` moet `users` zijn
- Check logs voor errors

### Auth user wordt niet verwijderd
- Check of cleanup functie correct werkt: `SELECT public.cleanup_specific_orphan_auth_user('auth-user-id'::UUID);`
- Check of auth user nog ergens wordt gebruikt: gebruik verificatie query hierboven
- Check of auth user een admin account is (admin accounts worden niet verwijderd)

### Errors in logs
- Check server logs voor stack traces
- Check database logs voor trigger errors
- Verifieer dat cleanup functie correct is aangemaakt

---

## Test Resultaten Template

```
Test Case 1: Single-Org Delete - Pelgrim
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 2: Multi-Org Delete - Pelgrim
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 3: Single-Org Delete - Guide
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 4: Multi-Org Delete - Guide
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 5: Admin Account Protection
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 6: Organisatie Delete (Cascade)
- [ ] ✅ Passed / ❌ Failed
- Notes: 

Test Case 7: Edge Cases
- [ ] ✅ Passed / ❌ Failed
- Notes: 
```

