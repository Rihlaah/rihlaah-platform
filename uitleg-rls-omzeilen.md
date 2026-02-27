# Waarom RLS Omzeilen? (En Is Het Veilig?)

## Het Probleem: Infinite Recursion

### Wat gebeurt er?

1. **Admin probeert in te loggen**
   - Code roept `userService.getById(auth_user_id)` aan
   - Dit doet: `SELECT * FROM users WHERE auth_user_id = '...'`

2. **RLS Policy wordt geëvalueerd**
   - Policy `users_select_own_org` zegt: "Je mag alleen users zien van je eigen organisatie"
   - Om te checken welke organisatie dat is, doet de policy:
     ```sql
     SELECT organisatie_id FROM users WHERE auth_user_id = auth.uid()
     ```

3. **Infinite Recursion!**
   - Deze query (`SELECT FROM users`) triggert **opnieuw** de `users_select_own_org` policy
   - Die policy doet **opnieuw** `SELECT FROM users`
   - Die triggert **opnieuw** de policy...
   - **BOOM!** Infinite recursion error

## De Oplossing: SECURITY DEFINER Functies

### Wat doen SECURITY DEFINER functies?

```sql
CREATE FUNCTION get_user_organisatie_ids(auth_uid uuid)
SECURITY DEFINER  -- <-- Dit is de key!
```

**`SECURITY DEFINER`** betekent:

- De functie draait met de rechten van de **functie eigenaar** (meestal de database admin)
- **Niet** met de rechten van de gebruiker die de functie aanroept
- **RLS policies worden omzeild** binnen de functie

### Waarom is dit veilig?

1. **De functie wordt alleen aangeroepen vanuit policies**
   - Policies controleren al wie toegang heeft
   - De functie is alleen een "helper" om data op te halen

2. **De functie doet alleen een simpele lookup**
   - Het haalt alleen `organisatie_id` op voor een gegeven `auth_user_id`
   - Het wijzigt geen data
   - Het geeft geen extra toegang

3. **De policy controleert nog steeds toegang**
   - De policy checkt: "Is deze `organisatie_id` in de lijst van organisaties waar de user bij hoort?"
   - Als de user niet bij die organisatie hoort, wordt toegang geweigerd

### Analoog voorbeeld:

Stel je voor dat je een deur hebt met een slot:

- **Normaal**: Je moet eerst je sleutel laten zien (RLS check)
- **Probleem**: Om je sleutel te laten zien, moet je eerst door de deur (infinite recursion!)
- **Oplossing**: Er is een klein raampje (SECURITY DEFINER functie) waar je je sleutel doorheen kunt laten zien, zonder door de deur te gaan

## Alternatieve Oplossing (Zonder RLS Omzeilen)

We kunnen ook een andere policy structuur gebruiken die niet recursief is:

### Optie 1: Gebruik alleen `users_select_self` voor login

```sql
-- Deze policy is NIET recursief (checkt alleen auth_user_id)
CREATE POLICY users_select_self
ON public.users
FOR SELECT
USING (auth_user_id = auth.uid());
```

**Probleem**: Dit werkt alleen voor users die hun eigen record willen zien, niet voor organisatoren die andere users willen zien.

### Optie 2: Gebruik een andere tabel structuur

We zouden organisatie membership in een aparte tabel kunnen zetten, maar dat is een grote refactor.

### Optie 3: Gebruik JWT claims

We zouden organisatie info in JWT tokens kunnen stoppen, maar dat is complex.

## Conclusie

**SECURITY DEFINER functies zijn veilig omdat:**

1. Ze worden alleen gebruikt als "helper" functies binnen policies
2. Ze wijzigen geen data
3. De policy controleert nog steeds toegang
4. Het is een standaard PostgreSQL patroon voor dit soort problemen

**Alternatief zonder RLS omzeilen:**

- Moeilijker te implementeren
- Vereist mogelijk grote refactoring
- SECURITY DEFINER is de standaard oplossing voor dit probleem

## Best Practice

In PostgreSQL documentatie wordt `SECURITY DEFINER` aanbevolen voor:

- Helper functies die worden gebruikt in RLS policies
- Functies die data moeten lezen om policies te evalueren
- Precies ons use case!

**Bron**: [PostgreSQL RLS Best Practices](https://www.postgresql.org/docs/current/sql-createpolicy.html)
