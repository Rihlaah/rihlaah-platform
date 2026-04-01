# Fase D Validatie Resultaten

## ✅ Wat is goed:

1. **RLS Status**: Alle tabellen hebben RLS ingeschakeld ✅
2. **Pilgrims Policies**: 8 policies, allemaal met `organisatie_id` checks en array-based role checks ✅
3. **Guides Policies**: 11 policies, allemaal met `organisatie_id` checks en array-based role checks ✅
4. **Trips Policies**: 5 policies, allemaal met `organisatie_id` checks en array-based role checks ✅
5. **Trip Pilgrims Policies**: 1 policy met `organisatie_id` check via trips join ✅
6. **Admin Policies**: Bestaan voor alle tabellen ✅

## ❌ Probleem: Users Policies

**Huidige situatie:**

- 9 policies voor `public.users`
- **Probleem 1**: De policy "Organisators can view users in their organization" gebruikt `current_setting('app.current_organisatie_id')` - dit is NIET de juiste manier voor multi-org
- **Probleem 2**: Er ontbreken policies voor organisatoren om users in hun organisatie te beheren:
  - ❌ INSERT policy met organisatie_id check
  - ❌ UPDATE policy met organisatie_id check
  - ❌ DELETE policy met organisatie_id check
- **Probleem 3**: De bestaande policies gebruiken GEEN array-based role checks (ze gebruiken `true` of `auth_user_id = auth.uid()`)

**Huidige users policies:**

1. "Admins can delete users" - `true` (oké voor admin)
2. "Admins can insert users" - `true` (oké voor admin)
3. "Admins can update users" - `true` (oké voor admin)
4. "Admins can view all users" - `true` (oké voor admin)
5. "Allow authenticated users to insert users" - `auth.uid() IS NOT NULL` (te breed!)
6. "Organisators can view users in their organization" - gebruikt `current_setting('app.current_organisatie_id')` ❌
7. "Users can update their own data" - `auth_user_id = auth.uid()` (oké)
8. "Users can view their own data" - `auth_user_id = auth.uid()` (oké)
9. "Users can view their own record" - `auth_user_id = auth.uid()` (oké)

## Conclusie

**Fase D is NIET volledig voltooid:**

- ✅ Pilgrims, Guides, Trips, Trip Pilgrims: Volledig geïmplementeerd
- ❌ Users: Policies moeten worden aangepast voor multi-org isolatie

## Aanbevolen Actie

Maak een script om de users policies te fixen volgens Fase D.4 van het migratieplan:

1. Verwijder de verkeerde policy "Organisators can view users in their organization"
2. Verwijder de te brede policy "Allow authenticated users to insert users"
3. Voeg nieuwe policies toe met organisatie_id checks en array-based role checks:
   - SELECT: Users kunnen alleen users van eigen organisatie zien
   - INSERT: Organisatoren/admins kunnen users in eigen org aanmaken
   - UPDATE: Organisatoren/admins kunnen users in eigen org bewerken
   - DELETE: Organisatoren/admins kunnen users in eigen org verwijderen
   - SELECT: Users kunnen eigen record zien (blijft bestaan)
