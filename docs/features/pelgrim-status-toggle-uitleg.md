# Uitleg: Pelgrim Activeren/Deactiveren Functionaliteit

## Huidige Implementatie

### Locatie

**Bestand**: `app/dashboard/organisator/pelgrims/[id]/page.tsx`

### Wat gebeurt er?

1. **Knop op Pelgrim Profiel Pagina** (regel 1655-1660)

   ```typescript
   <button onClick={handleStatusToggle}>
     {pilgrimUser?.status === 'actief' ? 'Account deactiveren' : 'Account activeren'}
   </button>
   ```

   - De knop toont "Account deactiveren" als `pilgrimUser.status === 'actief'`
   - De knop toont "Account activeren" als `pilgrimUser.status !== 'actief'`

2. **Functie die wordt aangeroepen** (regel 272-292)

   ```typescript
   const handleStatusToggle = async () => {
     // Use status from public.users (lowercase)
     const currentStatus = pilgrimUser.status || 'actief';
     const newStatus = currentStatus === 'actief' ? 'inactief' : 'actief';

     // Update status in public.users table (not in pilgrims table)
     const updatedUser = await userService.updateStatus(pilgrimUser.id, newStatus);
   };
   ```

3. **Service Functie** (regel 1438-1450 in `lib/database.ts`)
   ```typescript
   async updateStatus(id: string, status: 'actief' | 'inactief' | 'pending') {
     const { data, error } = await supabase
       .from('users')
       .update({
         status: status,
         updated_at: new Date().toISOString()
       })
       .eq('id', id)
   }
   ```

## Welke Kolom wordt Geupdate?

### ✅ **`users.status`** kolom in de **`users`** tabel

**Details:**

- **Tabel**: `public.users`
- **Kolom**: `status`
- **Mogelijke waarden**: `'actief'`, `'inactief'`, `'pending'`
- **Update**: Wordt gezet op `'actief'` of `'inactief'` (toggle)

### ❌ **`pilgrims.accountstatus`** wordt **NIET** geupdate

**Belangrijk:**

- Er bestaat een `pilgrimService.updateStatus()` functie die `pilgrims.accountstatus` zou updaten
- Deze functie wordt **NIET gebruikt** in de UI
- De comment in de code bevestigt dit: "Update status in public.users table (not in pilgrims table)"

## Weergave op de Pagina

**Regel 1624-1627**: De status wordt getoond als:

```typescript
<p className="text-sm font-medium text-gray-700 mb-1">Accountstatus</p>
<span className={...}>
  {getStatusDisplayText(pilgrimUser?.status)}
</span>
```

**Opmerking**:

- De label zegt "Accountstatus", maar de waarde komt uit `pilgrimUser.status` (uit `users` tabel)
- Dit is een **inconsistentie in de UI**: de label suggereert `pilgrims.accountstatus`, maar toont `users.status`

## Conclusie

**Huidige functionaliteit:**

- ✅ Update: `users.status` kolom in `users` tabel
- ❌ Update NIET: `pilgrims.accountstatus` kolom in `pilgrims` tabel
- ✅ Toegangscontrole: Gebruikt `users.status` (correct)
- ⚠️ UI Label: Zegt "Accountstatus" maar toont `users.status` (verwarrend)

**Impact van het verwijderen van `accountstatus`:**

- ✅ **Geen impact** op de activeren/deactiveren functionaliteit
- ✅ De functionaliteit werkt al volledig met `users.status`
- ✅ Alleen de UI label moet worden aangepast (van "Accountstatus" naar "Status" of "Account Status")
