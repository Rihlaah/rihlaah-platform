# Testplan Fase C: Array-Based Roles

## Doel

Valideren dat de migratie naar array-based roles succesvol is en alle functionaliteit correct werkt.

---

## Voorbereiding

### Stap 0.1: TypeScript Compilatie

**Actie**: Controleer of TypeScript zonder errors compileert

```bash
pnpm exec tsc --noEmit
```

**Acceptatie**: ✅ Geen TypeScript errors

---

## Test 1: Login & Authenticatie

### Test 1.1: Login met Admin

**Actie**:

1. Log in met een admin account
2. Controleer of je naar het admin dashboard wordt doorgestuurd

**Verwachting**:

- Login succesvol
- Redirect naar `/dashboard/admin`
- Geen errors in console

**Acceptatie**: ✅ Admin kan inloggen en wordt naar admin dashboard gestuurd

---

### Test 1.2: Login met Organisator

**Actie**:

1. Log in met een organisator account
2. Controleer of je naar het organisator dashboard wordt doorgestuurd

**Verwachting**:

- Login succesvol
- Redirect naar `/dashboard/organisator`
- Geen errors in console

**Acceptatie**: ✅ Organisator kan inloggen en wordt naar organisator dashboard gestuurd

---

### Test 1.3: Login met Guide

**Actie**:

1. Log in met een guide account
2. Controleer of je naar het guide dashboard wordt doorgestuurd

**Verwachting**:

- Login succesvol
- Redirect naar `/dashboard/guide`
- Geen errors in console

**Acceptatie**: ✅ Guide kan inloggen en wordt naar guide dashboard gestuurd

---

### Test 1.4: Login met Pilgrim

**Actie**:

1. Log in met een pilgrim account
2. Controleer of je naar het pilgrim dashboard wordt doorgestuurd

**Verwachting**:

- Login succesvol
- Redirect naar `/dashboard/pilgrim`
- Geen errors in console

**Acceptatie**: ✅ Pilgrim kan inloggen en wordt naar pilgrim dashboard gestuurd

---

## Test 2: Dashboard Routing

### Test 2.1: Admin Dashboard Toegang

**Actie**:

1. Log in als admin
2. Navigeer naar `/dashboard/admin`
3. Controleer of alle secties zichtbaar zijn (Reisorganisaties, Organisatoren, Begeleiders, Reizen, Pelgrims)

**Verwachting**:

- Admin dashboard laadt zonder errors
- Alle metric cards zijn zichtbaar
- Geen console errors

**Acceptatie**: ✅ Admin dashboard werkt correct

---

### Test 2.2: Organisator Dashboard Toegang

**Actie**:

1. Log in als organisator
2. Navigeer naar `/dashboard/organisator`
3. Controleer of organisator-specifieke content zichtbaar is

**Verwachting**:

- Organisator dashboard laadt zonder errors
- Alleen data van eigen organisatie is zichtbaar
- Geen console errors

**Acceptatie**: ✅ Organisator dashboard werkt correct

---

### Test 2.3: Guide Dashboard Toegang

**Actie**:

1. Log in als guide
2. Navigeer naar `/dashboard/guide`
3. Controleer of guide-specifieke content zichtbaar is

**Verwachting**:

- Guide dashboard laadt zonder errors
- Guide-specifieke informatie is zichtbaar
- Geen console errors

**Acceptatie**: ✅ Guide dashboard werkt correct

---

### Test 2.4: Pilgrim Dashboard Toegang

**Actie**:

1. Log in als pilgrim
2. Navigeer naar `/dashboard/pilgrim`
3. Controleer of pilgrim-specifieke content zichtbaar is

**Verwachting**:

- Pilgrim dashboard laadt zonder errors
- Pilgrim-specifieke informatie is zichtbaar
- Geen console errors

**Acceptatie**: ✅ Pilgrim dashboard werkt correct

---

## Test 3: Access Control & RLS Policies

### Test 3.1: Organisator Ziet Alleen Eigen Data

**Actie**:

1. Log in als organisator van organisatie A
2. Navigeer naar pelgrims overzicht
3. Controleer of alleen pelgrims van organisatie A zichtbaar zijn

**Verwachting**:

- Alleen pelgrims van eigen organisatie zijn zichtbaar
- Pelgrims van andere organisaties zijn niet zichtbaar
- Geen errors

**Acceptatie**: ✅ RLS policies werken correct voor organisatoren

---

### Test 3.2: Admin Ziet Alle Data

**Actie**:

1. Log in als admin
2. Navigeer naar gebruikers overzicht (`/dashboard/admin/gebruikers`)
3. Controleer of alle gebruikers zichtbaar zijn (van alle organisaties)

**Verwachting**:

- Alle gebruikers zijn zichtbaar
- Geen errors

**Acceptatie**: ✅ Admin heeft toegang tot alle data

---

### Test 3.3: Guide Ziet Alleen Eigen Organisatie Data

**Actie**:

1. Log in als guide
2. Controleer of guide alleen data van eigen organisatie ziet

**Verwachting**:

- Guide ziet alleen relevante data van eigen organisatie
- Geen toegang tot data van andere organisaties
- Geen errors

**Acceptatie**: ✅ RLS policies werken correct voor guides

---

### Test 3.4: Pilgrim Ziet Alleen Eigen Data

**Actie**:

1. Log in als pilgrim
2. Controleer of pilgrim alleen eigen profiel en gerelateerde data ziet

**Verwachting**:

- Pilgrim ziet alleen eigen profiel
- Geen toegang tot andere pelgrims
- Geen errors

**Acceptatie**: ✅ RLS policies werken correct voor pilgrims

---

## Test 4: User Creation

### Test 4.1: Nieuwe Pelgrim Aanmaken

**Actie**:

1. Log in als organisator
2. Navigeer naar "Pelgrims" > "Nieuw"
3. Vul alle velden in en maak een nieuwe pelgrim aan
4. Controleer of pelgrim correct wordt aangemaakt

**Verwachting**:

- Pelgrim wordt aangemaakt zonder errors
- `users.role` bevat `['pilgrim']` (array formaat)
- Pelgrim is zichtbaar in pelgrims overzicht
- Geen console errors

**Acceptatie**: ✅ Nieuwe pelgrim wordt correct aangemaakt met array-based role

---

### Test 4.2: Nieuwe Begeleider Aanmaken

**Actie**:

1. Log in als organisator
2. Navigeer naar "Begeleiders" > "Nieuw"
3. Vul alle velden in en maak een nieuwe begeleider aan
4. Controleer of begeleider correct wordt aangemaakt

**Verwachting**:

- Begeleider wordt aangemaakt zonder errors
- `users.role` bevat `['guide']` (array formaat)
- Begeleider is zichtbaar in begeleiders overzicht
- Geen console errors

**Acceptatie**: ✅ Nieuwe begeleider wordt correct aangemaakt met array-based role

---

### Test 4.3: Nieuwe Organisator Aanmaken (Admin)

**Actie**:

1. Log in als admin
2. Navigeer naar organisatoren overzicht
3. Maak een nieuwe organisator aan
4. Controleer of organisator correct wordt aangemaakt

**Verwachting**:

- Organisator wordt aangemaakt zonder errors
- `users.role` bevat `['organisator']` (array formaat)
- Organisator is zichtbaar in organisatoren overzicht
- Geen console errors

**Acceptatie**: ✅ Nieuwe organisator wordt correct aangemaakt met array-based role

---

## Test 5: Storage Policies

### Test 5.1: Guide Document Upload

**Actie**:

1. Log in als organisator
2. Navigeer naar een begeleider profiel
3. Upload een document voor de begeleider
4. Controleer of upload succesvol is

**Verwachting**:

- Document wordt geüpload zonder errors
- Document is zichtbaar in begeleider profiel
- Geen console errors
- Storage policy werkt correct (array-based role check)

**Acceptatie**: ✅ Guide document upload werkt met array-based roles

---

### Test 5.2: Guide Photo Upload

**Actie**:

1. Log in als organisator
2. Navigeer naar een begeleider profiel
3. Upload een foto voor de begeleider
4. Controleer of upload succesvol is

**Verwachting**:

- Foto wordt geüpload zonder errors
- Foto is zichtbaar in begeleider profiel
- Geen console errors
- Storage policy werkt correct (array-based role check)

**Acceptatie**: ✅ Guide photo upload werkt met array-based roles

---

### Test 5.3: Guide Document Download

**Actie**:

1. Log in als organisator
2. Navigeer naar een begeleider profiel met geüploade documenten
3. Probeer een document te downloaden/bekijken
4. Controleer of download succesvol is

**Verwachting**:

- Document kan worden gedownload/bekeken
- Geen errors
- Storage policy werkt correct

**Acceptatie**: ✅ Guide document download werkt met array-based roles

---

## Test 6: Database Queries

### Test 6.1: Array Query Test

**Actie**: Voer de volgende query uit in Supabase SQL Editor:

```sql
-- Test array query voor guides
SELECT
    id,
    email,
    role
FROM public.users
WHERE role && ARRAY['guide']::text[];
```

**Verwachting**:

- Query retourneert alle users met 'guide' rol
- Geen errors
- Resultaten zijn correct

**Acceptatie**: ✅ Array queries werken correct

---

### Test 6.2: Multiple Roles Query Test

**Actie**: Voer de volgende query uit:

```sql
-- Test query voor users met organisator OF guide rol
SELECT
    id,
    email,
    role
FROM public.users
WHERE role && ARRAY['organisator', 'guide']::text[];
```

**Verwachting**:

- Query retourneert alle users met 'organisator' OF 'guide' rol
- Geen errors
- Resultaten zijn correct

**Acceptatie**: ✅ Multiple roles queries werken correct

---

## Test 7: Admin Metrics

### Test 7.1: Admin Dashboard Metrics

**Actie**:

1. Log in als admin
2. Navigeer naar `/dashboard/admin`
3. Controleer of alle metrics correct worden getoond:
   - Reisorganisaties count
   - Organisatoren count
   - Begeleiders count (moet users met `role && ARRAY['guide']` tellen)
   - Reizen count
   - Pelgrims count

**Verwachting**:

- Alle metrics zijn zichtbaar
- Aantallen zijn correct
- Geen console errors
- Begeleiders count gebruikt array-based query

**Acceptatie**: ✅ Admin metrics werken correct met array-based roles

---

## Test 8: User Profile Pages

### Test 8.1: Pelgrim Profiel Pagina

**Actie**:

1. Log in als organisator
2. Navigeer naar een pelgrim profiel pagina
3. Controleer of alle informatie correct wordt getoond
4. Test status toggle (actief/inactief)

**Verwachting**:

- Profiel pagina laadt zonder errors
- Alle informatie is zichtbaar
- Status toggle werkt
- Geen console errors

**Acceptatie**: ✅ Pelgrim profiel pagina werkt correct

---

### Test 8.2: Begeleider Profiel Pagina

**Actie**:

1. Log in als organisator
2. Navigeer naar een begeleider profiel pagina
3. Controleer of alle informatie correct wordt getoond
4. Test status toggle (actief/inactief)

**Verwachting**:

- Profiel pagina laadt zonder errors
- Alle informatie is zichtbaar
- Status toggle werkt
- Geen console errors

**Acceptatie**: ✅ Begeleider profiel pagina werkt correct

---

## Test 9: Excel Import

### Test 9.1: Pelgrims Excel Import

**Actie**:

1. Log in als organisator
2. Navigeer naar pelgrims overzicht
3. Importeer een Excel bestand met pelgrims
4. Controleer of pelgrims correct worden aangemaakt

**Verwachting**:

- Excel import werkt zonder errors
- Alle pelgrims worden aangemaakt
- `users.role` bevat `['pilgrim']` voor alle geïmporteerde pelgrims
- Geen console errors

**Acceptatie**: ✅ Excel import werkt correct met array-based roles

---

## Test 10: Console Errors Check

### Test 10.1: Algemene Console Check

**Actie**:

1. Open browser developer tools (F12)
2. Navigeer door de applicatie (admin, organisator, guide, pilgrim dashboards)
3. Controleer console voor errors

**Verwachting**:

- Geen TypeScript errors
- Geen runtime errors
- Geen network errors gerelateerd aan role queries

**Acceptatie**: ✅ Geen console errors

---

## Test 11: Edge Cases

### Test 11.1: User met Meerdere Rollen (Toekomst)

**Actie**:

1. (Optioneel) Test met een user die meerdere rollen heeft
2. Controleer of routing en access control correct werken

**Verwachting**:

- User met meerdere rollen wordt correct behandeld
- Primary role wordt gebruikt voor routing
- Access control werkt voor alle rollen

**Acceptatie**: ✅ Meerdere rollen worden correct afgehandeld

---

## Samenvatting

### Checklist

- [ ] Test 1: Login & Authenticatie (alle rollen)
- [ ] Test 2: Dashboard Routing (alle dashboards)
- [ ] Test 3: Access Control & RLS Policies
- [ ] Test 4: User Creation (pelgrim, begeleider, organisator)
- [ ] Test 5: Storage Policies (upload/download)
- [ ] Test 6: Database Queries (array queries)
- [ ] Test 7: Admin Metrics
- [ ] Test 8: User Profile Pages
- [ ] Test 9: Excel Import
- [ ] Test 10: Console Errors Check
- [ ] Test 11: Edge Cases (optioneel)

### Acceptatiecriteria

✅ Alle tests moeten slagen zonder errors
✅ Geen TypeScript compilatie errors
✅ Geen runtime errors in console
✅ Alle functionaliteit werkt zoals verwacht
✅ Array-based roles worden correct gebruikt in queries en policies

---

## Rollback Plan (indien nodig)

Als er kritieke problemen zijn:

1. Stop de applicatie
2. Herstel database backup (indien nodig)
3. Revert code changes via git
4. Herstart applicatie

---

## Notities

- Test in development omgeving eerst
- Documenteer eventuele problemen
- Test met verschillende browsers indien mogelijk
- Controleer database queries in Supabase logs
