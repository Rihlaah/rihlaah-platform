# Analyse: Ongewenst Pre-fill Gedrag bij Extra Pelgrims

## Probleemomschrijving

Op de pagina `/complete-profile` worden voor extra pelgrims (index > 0) **standaard** de adresgegevens en contactgegevens van de hoofdboeker ingevuld, terwijl de velden leeg zouden moeten zijn en de checkboxes uit zouden moeten staan.

## Gewenste Werking

1. **Standaard (Nieuw):** Alle velden leeg, checkboxes ("Gebruik gegevens hoofdboeker") uitgevinkt.
2. **Checkbox Actie:** Pas als de gebruiker het vinkje aanzet, worden de gegevens overgenomen.
3. **Bij Opgeslagen Draft:** Als er _eigen_ data in de database staat (bijv. een ander adres), moet die data getoond worden en het vinkje uit staan.

## Verantwoordelijke Code-Blokken

### 1. State Initialisatie (Regels 188-232)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx`, regels 185-232

**Problematische Code:**

```typescript
booking.booking_pilgrims?.forEach((pilgrim, index) => {
  const isMainBooker = pilgrim.type === 'main';

  // Determine if we should use main booker data based on whether this pilgrim has their own data
  const hasOwnContactData = !!(pilgrim.email || pilgrim.phone);
  const hasOwnAddressData = !!(pilgrim.address || pilgrim.postal_code || pilgrim.city);
  const hasOwnEmergencyContact = !!(
    pilgrim.noodcontact_naam ||
    pilgrim.noodcontact_mobiel ||
    pilgrim.noodcontact_relatie
  );

  initialData[pilgrim.id] = {
    // ... andere velden ...
    email: pilgrim.email || '',
    phone: pilgrim.phone || '',
    address: pilgrim.address || '',
    postalCode: pilgrim.postal_code || '',
    city: pilgrim.city || '',

    // ❌ PROBLEEM: Checkbox wordt op 'true' gezet als er GEEN eigen data is
    useMainBookerData: isMainBooker ? false : !hasOwnContactData,
    useMainBookerAddress: isMainBooker ? false : !hasOwnAddressData,
    useMainBookerEmergencyContact: isMainBooker ? false : !hasOwnEmergencyContact,
  };
});
```

**Uitleg:**

- **Regel 221:** `useMainBookerData: isMainBooker ? false : !hasOwnContactData`
  - Als pelgrim GEEN eigen email/phone heeft → checkbox = `true`
  - Dit betekent: velden worden verborgen en gebruiker denkt dat data al is ingevuld
- **Regel 224:** `useMainBookerAddress: isMainBooker ? false : !hasOwnAddressData`
  - Als pelgrim GEEN eigen adres heeft → checkbox = `true`
  - Dit betekent: velden worden verborgen
- **Regel 231:** `useMainBookerEmergencyContact: isMainBooker ? false : !hasOwnEmergencyContact`
  - Als pelgrim GEEN eigen noodcontact heeft → checkbox = `true`
  - Dit betekent: velden worden verborgen

### 2. Default Values (Regels 204-210)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx`, regels 204-210

**Code:**

```typescript
// Email: Use from booking_pilgrims for ALL pilgrims (not just main booker)
email: pilgrim.email || '',
// Phone: Use from booking_pilgrims for ALL pilgrims (not just main booker)
phone: pilgrim.phone || '',
// Address fields: Use from booking_pilgrims for ALL pilgrims (not just main booker)
address: pilgrim.address || '',
postalCode: pilgrim.postal_code || '',
city: pilgrim.city || '',
```

**Uitleg:**

- Deze code is **correct**: velden worden alleen gevuld als er data in de database staat.
- Als er geen data is, blijven ze leeg (`''`).
- **Dit is niet het probleem.**

### 3. useEffect voor Synchronisatie (Regels 310-371)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx`, regels 310-371

**Code:**

```typescript
// Real-time synchronization: Copy emergency contact data from main booker when checkbox is checked
useEffect(() => {
  // ... code die data kopieert als checkbox aan staat ...
}, [
  mainBookerId,
  formData[mainBookerId]?.emergencyContactName,
  formData[mainBookerId]?.emergencyContactPhone,
  formData[mainBookerId]?.emergencyContactRelation,
  JSON.stringify(sortedPilgrims.map((p) => formData[p.id]?.useMainBookerEmergencyContact)),
]);
```

**Uitleg:**

- Deze `useEffect` kopieert alleen data als de checkbox **aan** staat.
- Dit werkt correct: het kopieert niet automatisch bij het laden.
- **Dit is niet het probleem.**

### 4. handleSubmit en handleSaveDraft (Regels 399-409, 565-575)

**Locatie:** `app/booking/complete-profile/CompleteProfileForm.tsx`, regels 399-409 en 565-575

**Code:**

```typescript
// Copy address data from main booker to pilgrims with useMainBookerAddress === true
if (mainBookerData) {
  Object.keys(submissionData).forEach((pilgrimId) => {
    const pilgrim = submissionData[pilgrimId];
    if (pilgrim.useMainBookerAddress && pilgrimId !== mainBookerId) {
      pilgrim.address = mainBookerData.address;
      pilgrim.postalCode = mainBookerData.postalCode;
      pilgrim.city = mainBookerData.city;
    }
    // ...zelfde voor emergency contact...
  });
}
```

**Uitleg:**

- Deze code kopieert data alleen als de checkbox **aan** staat tijdens submit.
- Dit werkt correct.
- **Dit is niet het probleem.**

## Waarom Worden Velden Nu Standaard Gevuld?

### Hoofdoorzaak: Checkbox State Initialisatie

Het probleem zit in de **logica van de checkbox initialisatie** (regels 221, 224, 231):

**Huidige Logica:**

```typescript
// Als pelgrim GEEN eigen data heeft → checkbox = true
useMainBookerData: isMainBooker ? false : !hasOwnContactData;
```

**Gevolg:**

1. Extra pelgrim heeft geen eigen email/phone in database
2. `hasOwnContactData = false`
3. `useMainBookerData = !false = true` (checkbox wordt aangevinkt)
4. UI verbergt de velden (regel 1043: `{(!pilgrimData.useMainBookerData || isMain) && ...}`)
5. Gebruiker ziet geen velden en denkt dat data al is ingevuld

**Visueel Effect:**

- Checkbox staat **aan** (maar gebruiker ziet dit misschien niet direct)
- Velden zijn **verborgen**
- Gebruiker denkt: "Data is al ingevuld, ik hoef niets te doen"
- Bij submit worden de lege waarden van de hoofdboeker gekopieerd

## Advies: Hoe Logica Omdraaien

### Oplossing: Checkboxes Standaard op `false`

**Nieuwe Logica:**

```typescript
// Checkboxes moeten ALTIJD op false staan bij initialisatie
// Alleen als er expliciet in de database staat dat de pelgrim de hoofdboeker data gebruikt,
// zou de checkbox op true moeten staan (maar we hebben geen database kolom hiervoor)

useMainBookerData: false,  // Altijd false bij initialisatie
useMainBookerAddress: false,  // Altijd false bij initialisatie
useMainBookerEmergencyContact: false,  // Altijd false bij initialisatie
```

**Redenering:**

1. **Standaard:** Checkboxes uit, velden zichtbaar en leeg
2. **Gebruiker Actie:** Gebruiker vinkt checkbox aan → velden worden verborgen → data wordt gekopieerd
3. **Bij Draft:** Als er eigen data in database staat, wordt die getoond (velden zijn zichtbaar, checkbox uit)

### Alternatieve Oplossing: Database Flag

Als we willen onthouden of een gebruiker de checkbox heeft aangevinkt, kunnen we een database kolom toevoegen:

- `booking_pilgrims.use_main_booker_address` (BOOLEAN)
- `booking_pilgrims.use_main_booker_contact` (BOOLEAN)
- `booking_pilgrims.use_main_booker_emergency_contact` (BOOLEAN)

Dan kunnen we initialiseren:

```typescript
useMainBookerAddress: pilgrim.use_main_booker_address || false;
```

**Maar:** Dit is complexer en vereist database migratie. De simpele oplossing (altijd `false` bij initialisatie) is voldoende.

## Conclusie

**Probleem:** Checkboxes worden automatisch op `true` gezet als er geen eigen data is, waardoor velden verborgen worden.

**Oplossing:** Checkboxes moeten standaard op `false` staan, ongeacht of er data is of niet. Alleen als de gebruiker expliciet de checkbox aanzet, worden de velden verborgen en data gekopieerd.

**Impact:** Gebruikers moeten nu zelf de checkbox aanzetten als ze de hoofdboeker data willen gebruiken, wat beter is voor UX (expliciete actie i.p.v. impliciete assumptie).
