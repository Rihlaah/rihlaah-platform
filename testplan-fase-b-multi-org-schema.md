# Testplan Fase B: Multi-Org Schema

## Overzicht

Dit testplan verifieert dat alle schema wijzigingen van Fase B correct zijn uitgevoerd en dat de applicatie nog steeds werkt.

---

## Test 1: Login Functionaliteit

**Doel**: Verifieer dat bestaande gebruikers nog kunnen inloggen

**Stappen**:

1. Open de applicatie
2. Log in met een bestaand account (organisator, guide, of pelgrim)
3. Controleer of login succesvol is
4. Controleer of je naar het juiste dashboard wordt doorgestuurd

**Verwachte resultaat**:

- ✅ Login werkt zonder errors
- ✅ Gebruiker wordt doorgestuurd naar correct dashboard
- ✅ Geen console errors

**Acceptatie**: Login functionaliteit werkt nog steeds

---

## Test 2: User/Pilgrim/Guide Aanmaken

**Doel**: Verifieer dat nieuwe gebruikers kunnen worden aangemaakt

**Stappen**:

1. Log in als organisator
2. Maak een nieuwe pelgrim aan:
   - Vul alle verplichte velden in
   - Gebruik een uniek e-mailadres binnen jouw organisatie
   - Submit het formulier
3. Maak een nieuwe begeleider aan:
   - Vul alle verplichte velden in
   - Gebruik een uniek e-mailadres binnen jouw organisatie
   - Submit het formulier

**Verwachte resultaat**:

- ✅ Pelgrim wordt succesvol aangemaakt
- ✅ Begeleider wordt succesvol aangemaakt
- ✅ Geen database errors
- ✅ Records zijn zichtbaar in de overzichten

**Acceptatie**: User/pilgrim/guide aanmaken werkt nog steeds

---

## Test 3: E-mail Validatie - Duplicate binnen Organisatie

**Doel**: Verifieer dat e-mail uniek moet zijn per organisatie (niet globaal)

**Stappen**:

1. Log in als organisator van Organisatie A
2. Maak een pelgrim aan met e-mail: `test@example.com`
3. Probeer nog een pelgrim aan te maken met hetzelfde e-mailadres: `test@example.com`
4. Submit het formulier

**Verwachte resultaat**:

- ❌ Tweede pelgrim metzelfde e-mail moet worden geweigerd
- ✅ Error message: "E-mail is al in gebruik" of vergelijkbaar
- ✅ Database constraint error (unique violation)

**Acceptatie**: Duplicate e-mail binnen één organisatie wordt geweigerd

---

## Test 4: E-mail Validatie - Zelfde E-mail in Andere Organisatie

**Doel**: Verifieer dat hetzelfde e-mailadres in een andere organisatie WEL mag bestaan

**Stappen**:

1. Log in als organisator van Organisatie A
2. Maak een pelgrim aan met e-mail: `multi-org@example.com`
3. Log uit
4. Log in als organisator van Organisatie B (andere organisatie)
5. Probeer een pelgrim aan te maken met hetzelfde e-mailadres: `multi-org@example.com`
6. Submit het formulier

**Verwachte resultaat**:

- ✅ Pelgrim wordt succesvol aangemaakt in Organisatie B
- ✅ Geen error over duplicate e-mail
- ✅ Beide pelgrims bestaan met hetzelfde e-mailadres maar in verschillende organisaties

**Acceptatie**: Zelfde e-mail mag in verschillende organisaties bestaan

**SQL Verificatie** (optioneel):

```sql
-- Check of beide pelgrims bestaan met zelfde e-mail maar verschillende organisaties
SELECT
    id,
    email,
    organisatie_id,
    auth_user_id
FROM public.pilgrims
WHERE email = 'multi-org@example.com';
-- Moet 2 rows tonen met verschillende organisatie_id
```

---

## Test 5: Overzichten en Queries

**Doel**: Verifieer dat overzichten en queries nog werken

**Stappen**:

1. Log in als organisator
2. Ga naar "Pelgrims" overzicht
3. Controleer of alle pelgrims van jouw organisatie worden getoond
4. Ga naar "Begeleiders" overzicht
5. Controleer of alle begeleiders van jouw organisatie worden getoond
6. Ga naar "Reizen" overzicht
7. Controleer of alle reizen van jouw organisatie worden getoond

**Verwachte resultaat**:

- ✅ Alle overzichten laden zonder errors
- ✅ Alleen data van jouw organisatie wordt getoond
- ✅ Geen console errors
- ✅ Queries zijn snel (gebruik maken van nieuwe indexen)

**Acceptatie**: Overzichten werken correct en tonen alleen eigen organisatie data

---

## Test 6: User Profiel Pagina

**Doel**: Verifieer dat profiel pagina's nog werken

**Stappen**:

1. Log in als organisator
2. Ga naar een pelgrim profiel pagina
3. Controleer of alle informatie wordt getoond
4. Ga naar een begeleider profiel pagina
5. Controleer of alle informatie wordt getoond
6. Probeer gegevens te bewerken (indien mogelijk)

**Verwachte resultaat**:

- ✅ Profiel pagina's laden zonder errors
- ✅ Alle informatie wordt correct getoond
- ✅ Bewerken werkt (indien mogelijk)
- ✅ Geen console errors

**Acceptatie**: Profiel pagina's werken correct

---

## Test 7: Database Queries - Index Usage

**Doel**: Verifieer dat nieuwe indexen worden gebruikt

**SQL Test** (uitvoeren in Supabase SQL Editor):

```sql
-- Test 1: Query met organisatie_id (moet index gebruiken)
EXPLAIN ANALYZE
SELECT * FROM public.users
WHERE organisatie_id = 'jouw-org-id-here'
LIMIT 10;

-- Test 2: Query met auth_user_id (moet index gebruiken)
EXPLAIN ANALYZE
SELECT * FROM public.users
WHERE auth_user_id = 'jouw-auth-user-id-here';

-- Test 3: Query met beide (moet composite index gebruiken)
EXPLAIN ANALYZE
SELECT * FROM public.users
WHERE organisatie_id = 'jouw-org-id-here'
  AND auth_user_id = 'jouw-auth-user-id-here';
```

**Verwachte resultaat**:

- ✅ EXPLAIN toont "Index Scan" in plaats van "Seq Scan"
- ✅ Query performance is goed (< 10ms voor kleine datasets)

**Acceptatie**: Indexen worden gebruikt en queries zijn snel

---

## Test 8: Multi-Org Scenario (Geavanceerd)

**Doel**: Verifieer dat hetzelfde auth_user_id in meerdere organisaties kan bestaan

**Stappen**:

1. Noteer een bestaand `auth_user_id` van een pelgrim in Organisatie A
2. Log in als organisator van Organisatie B
3. Maak een nieuwe pelgrim aan met een ander e-mailadres
4. (Optioneel) Update handmatig in database: zet `auth_user_id` naar hetzelfde als van Organisatie A
5. Verifieer dat beide pelgrims bestaan met hetzelfde `auth_user_id` maar verschillende `organisatie_id`

**SQL Verificatie**:

```sql
-- Check of zelfde auth_user_id in meerdere organisaties kan bestaan
SELECT
    id,
    email,
    organisatie_id,
    auth_user_id
FROM public.users
WHERE auth_user_id = 'test-auth-user-id'
ORDER BY organisatie_id;
-- Moet meerdere rows tonen met verschillende organisatie_id
```

**Verwachte resultaat**:

- ✅ Geen database constraint errors
- ✅ Beide records bestaan met hetzelfde `auth_user_id`
- ✅ Records hebben verschillende `organisatie_id`

**Acceptatie**: Multi-org scenario werkt (zelfde auth_user_id in verschillende organisaties)

---

## Test 9: Console Errors Check

**Doel**: Verifieer dat er geen JavaScript/TypeScript errors zijn

**Stappen**:

1. Open browser Developer Tools (F12)
2. Ga naar Console tab
3. Navigeer door de applicatie:
   - Login
   - Overzichten
   - Profiel pagina's
   - Formulieren
4. Controleer op errors

**Verwachte resultaat**:

- ✅ Geen TypeScript errors
- ✅ Geen JavaScript runtime errors
- ✅ Geen network errors (behalve normale 404s voor favicon etc.)

**Acceptatie**: Geen console errors

---

## Test 10: TypeScript Compilatie

**Doel**: Verifieer dat TypeScript code nog compileert

**Stappen**:

1. Open terminal in project directory
2. Voer uit: `pnpm exec tsc --noEmit` (of `npx tsc --noEmit`)
3. Controleer output

**Verwachte resultaat**:

- ✅ Geen TypeScript compilation errors
- ✅ Alle types zijn correct

**Acceptatie**: TypeScript compileert zonder errors

---

## Checklist

Gebruik deze checklist om te verifiëren dat alle tests zijn uitgevoerd:

- [ ] Test 1: Login functionaliteit
- [ ] Test 2: User/Pilgrim/Guide aanmaken
- [ ] Test 3: E-mail validatie - Duplicate binnen organisatie
- [ ] Test 4: E-mail validatie - Zelfde e-mail in andere organisatie
- [ ] Test 5: Overzichten en queries
- [ ] Test 6: User profiel pagina
- [ ] Test 7: Database queries - Index usage
- [ ] Test 8: Multi-org scenario (optioneel)
- [ ] Test 9: Console errors check
- [ ] Test 10: TypeScript compilatie

---

## Problemen en Oplossingen

### Probleem: E-mail validatie werkt niet meer

**Oplossing**: Controleer of de nieuwe unique indexen correct zijn aangemaakt. Check `unique_user_email_per_org`, `unique_pilgrim_email_per_org`, `unique_guide_email_per_org`.

### Probleem: Queries zijn traag

**Oplossing**: Controleer of performance indexen zijn aangemaakt. Check `idx_users_organisatie_id`, `idx_pilgrims_organisatie_id`, etc.

### Probleem: TypeScript errors

**Oplossing**: Controleer of alle type definities nog kloppen. Mogelijk moeten types worden aangepast voor multi-org model.

### Probleem: Database constraint errors

**Oplossing**: Controleer of alle constraints correct zijn verwijderd/aangemaakt. Check `analyze-auth-user-id-constraints.sql` resultaten.

---

## Volgende Stap

Na succesvolle tests kun je doorgaan naar **Fase C: Meerdere Rollen per User binnen Één Org**.
