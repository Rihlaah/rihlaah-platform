# Uitleg: Dropdown Status bij Pelgrim Aanmaken

## Huidige Situatie

### Flow bij Pelgrim Aanmaken:

1. **Formulier State** (regel 55)

   ```typescript
   accountstatus: 'Actief' as 'Actief' | 'Inactief';
   ```

2. **Dropdown in UI** (regels 398-407)

   ```typescript
   <select value={formData.accountstatus}>
     <option value="Actief">Actief</option>
     <option value="Inactief">Inactief</option>
   </select>
   ```

3. **Bij Submit** (regel 192)

   ```typescript
   accountstatus: formData.accountstatus,  // Wordt meegestuurd in pilgrimData
   ```

4. **In `pilgrimService.createWithUser()`** (regels 3532-3545)

   ```typescript
   // users record wordt aangemaakt met HARDCODED status
   status: 'actief',  // ← Altijd 'actief', ongeacht dropdown waarde!
   ```

5. **In `pilgrimService.createWithUser()`** (regels 3560-3573)
   ```typescript
   // accountstatus wordt genormaliseerd en opgeslagen in pilgrims tabel
   accountstatus: normalizedAccountstatus,  // 'Actief' → 'active'
   ```

**Probleem**: De dropdown waarde wordt genegeerd voor `users.status` (hardcoded 'actief'), maar wel gebruikt voor `pilgrims.accountstatus`.

---

## Gewenste Situatie

### Flow bij Pelgrim Aanmaken (met `users.status`):

1. **Formulier State** (blijft hetzelfde of hernoemen)

   ```typescript
   status: 'actief' as 'actief' | 'inactief'; // Of accountstatus behouden
   ```

2. **Dropdown in UI** (blijft hetzelfde, maar waarden aanpassen)

   ```typescript
   <select value={formData.status}>
     <option value="actief">Actief</option>
     <option value="inactief">Inactief</option>
   </select>
   ```

3. **Bij Submit** (waarde doorgeven voor users.status)

   ```typescript
   // De status waarde moet worden doorgegeven aan createWithUser()
   // Niet meer in pilgrimData, maar als aparte parameter
   ```

4. **In `pilgrimService.createWithUser()`** (regels 3532-3545)

   ```typescript
   // users record wordt aangemaakt met dropdown waarde
   status: statusFromForm,  // ← Gebruik dropdown waarde!
   ```

5. **In `pilgrimService.createWithUser()`** (regels 3560-3573)
   ```typescript
   // accountstatus wordt NIET meer gebruikt
   // Verwijder accountstatus uit insert statement
   ```

---

## Is Dit Mogelijk?

### ✅ **JA, dit is mogelijk!**

**Redenen:**

1. De dropdown bestaat al - we hoeven hem niet te verwijderen
2. De waarde wordt al opgehaald uit het formulier
3. We moeten alleen de waarde gebruiken voor `users.status` in plaats van `pilgrims.accountstatus`
4. Er is al een voorbeeld: `guideService.createWithUser()` doet dit al correct (regel 2708)

---

## Wat Moet Er Gebeuren?

### Optie A: Status Parameter Toevoegen (Aanbevolen)

**Wijzigingen:**

1. **Formulier State** (regel 55)
   - Houd `accountstatus` of hernoem naar `status`
   - Waarden: `'actief' | 'inactief'` (kleine letters, zoals `users.status`)

2. **Dropdown** (regels 400-405)
   - Waarden aanpassen: `value="actief"` en `value="inactief"` (kleine letters)

3. **Submit Handler** (regel 200)
   - Roep `createWithUser()` aan met status parameter:

   ```typescript
   const pilgrimResult = await pilgrimService.createWithUser(
     pilgrimData,
     temporaryPassword,
     userId,
     user.id,
     formData.status, // ← Nieuwe parameter voor users.status
   );
   ```

4. **`pilgrimService.createWithUser()` Signature** (regel 3512)

   ```typescript
   async createWithUser(
     pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>,
     password: string,
     authUserId: string,
     createdBy?: string,
     status?: 'actief' | 'inactief'  // ← Nieuwe parameter
   )
   ```

5. **`pilgrimService.createWithUser()` Implementation** (regel 3541)

   ```typescript
   status: status || 'actief',  // ← Gebruik parameter, default 'actief'
   ```

6. **`pilgrimService.createWithUser()` Implementation** (regels 3560-3573)
   - Verwijder `accountstatus` normalisatie logica
   - Verwijder `accountstatus: normalizedAccountstatus` uit insert

7. **Formulier Submit** (regel 192)
   - Verwijder `accountstatus: formData.accountstatus` uit `pilgrimData`

### Optie B: Status uit Formulier Data Halen

**Alternatief**: In plaats van een aparte parameter, kunnen we de status uit `pilgrimData` halen en dan verwijderen voordat we het inserten.

**Nadeel**: Minder duidelijk, omdat `pilgrimData` dan tijdelijk een veld bevat dat niet in de database komt.

---

## Vergelijking met Guides

**Guides doen dit al correct:**

```typescript
// guideService.createWithUser() (regel 2708)
status: formData.status as 'actief' | 'inactief' | 'pending',
```

**Pilgrims moeten hetzelfde doen:**

```typescript
// pilgrimService.createWithUser() (regel 3541)
status: status || 'actief',  // Gebruik parameter in plaats van hardcoded
```

---

## Impact Analyse

### ✅ **Voordelen:**

1. Dropdown blijft behouden (zoals gewenst)
2. Organisator kan status instellen bij aanmaken
3. Consistente aanpak met guides
4. `users.status` wordt correct gezet
5. Geen `pilgrims.accountstatus` meer nodig

### ⚠️ **Aandachtspunten:**

1. Waarden moeten worden aangepast: `'Actief'/'Inactief'` → `'actief'/'inactief'`
2. TypeScript types moeten worden aangepast
3. Default waarde: Als geen status wordt gekozen, gebruik `'actief'` (zoals nu)

### 🔄 **Wijzigingen Overzicht:**

- **Formulier**: Waarden aanpassen (kleine letters)
- **Submit**: Status doorgeven als parameter
- **Service**: Status parameter accepteren en gebruiken voor `users.status`
- **Service**: `accountstatus` verwijderen uit `pilgrims` insert

---

## Conclusie

**Ja, dit is mogelijk en aan te raden!**

De dropdown kan blijven bestaan, maar moet:

1. Waarden gebruiken die overeenkomen met `users.status` (`'actief'/'inactief'`)
2. De waarde doorgeven aan `createWithUser()` als parameter
3. De waarde gebruiken om `users.status` te zetten (in plaats van hardcoded 'actief')
4. `accountstatus` niet meer gebruiken voor `pilgrims` tabel

Dit is consistent met hoe guides werken en geeft organisatoren controle over de status bij aanmaken.
