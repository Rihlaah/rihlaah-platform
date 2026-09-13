# Testplan Fase 4: Verificatie na Verwijderen accountstatus

## Overzicht

Dit testplan beschrijft alle tests die moeten worden uitgevoerd om te verifiëren dat de verwijdering van `accountstatus` uit de `pilgrims` tabel correct is geïmplementeerd en dat alle functionaliteit nog steeds werkt.

---

## Pre-test Checklist

### Stap 0.1: TypeScript Compilatie

**Actie**: Controleer of TypeScript compileert zonder errors

**Optie A: TypeScript Type Check (sneller, alleen types)**

```bash
npx tsc --noEmit
```

**Optie B: Volledige Build (langzamer, maar test ook Next.js config)**

```bash
pnpm build
```

**Aanbeveling**: Start met **Optie A** (sneller). Als dat werkt, kun je optioneel **Optie B** doen voor volledige verificatie.

**Verwachting**:

- ✅ Geen TypeScript errors
- ✅ Alle types zijn correct

**Als er errors zijn**: Fix deze eerst voordat je verder gaat met testen.

---

## Test 1: TypeScript Types

### Test 1.1: Pilgrim Interface

**Actie**: Controleer of `accountstatus` niet meer bestaat in `Pilgrim` interface

**Verificatie**:

- Open `lib/types.ts`
- Check of `accountstatus` niet meer in `Pilgrim` interface staat
- Check of TypeScript compileert zonder errors

**Verwachting**: ✅ `accountstatus` is verwijderd, geen TypeScript errors

---

## Test 2: Pelgrim Aanmaken

### Test 2.1: Formulier Weergave

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Nieuw"

**Verificatie**:

- ✅ Formulier wordt getoond
- ✅ Status dropdown is aanwezig
- ✅ Dropdown heeft opties: "Actief" en "Inactief"
- ✅ Standaard waarde is "Actief" (actief)

**Verwachting**: Formulier werkt correct, dropdown is aanwezig

---

### Test 2.2: Pelgrim Aanmaken - Actief

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Nieuw"
3. Vul alle verplichte velden in
4. Zet Status op "Actief"
5. Upload profielfoto
6. Klik op "Pelgrim Aanmaken"

**Verificatie**:

- ✅ Pelgrim wordt aangemaakt zonder errors
- ✅ Geen console errors
- ✅ Redirect naar pelgrim detail pagina
- ✅ In database: `users.status = 'actief'`
- ✅ In database: `pilgrims.accountstatus` heeft DEFAULT waarde (kolom wordt verwijderd in Fase 3)

**Verwachting**: Pelgrim wordt aangemaakt, `users.status` is 'actief'

---

### Test 2.3: Pelgrim Aanmaken - Inactief

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Nieuw"
3. Vul alle verplichte velden in
4. Zet Status op "Inactief"
5. Upload profielfoto
6. Klik op "Pelgrim Aanmaken"

**Verificatie**:

- ✅ Pelgrim wordt aangemaakt zonder errors
- ✅ Geen console errors
- ✅ Redirect naar pelgrim detail pagina
- ✅ In database: `users.status = 'inactief'`
- ✅ Test login: Pelgrim kan NIET inloggen (toegangscontrole werkt)

**Verificatie Login**:

- Probeer in te loggen als deze pelgrim
- Verwachting: Login wordt geweigerd met error "Uw account is niet actief"

**Verwachting**: Pelgrim wordt aangemaakt, `users.status` is 'inactief', toegangscontrole werkt

---

### Test 2.4: Pelgrim Aanmaken - Standaard Waarde

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Nieuw"
3. Vul alle verplichte velden in
4. Laat Status dropdown staan op standaard waarde (niet aanpassen)
5. Upload profielfoto
6. Klik op "Pelgrim Aanmaken"

**Verificatie**:

- ✅ Pelgrim wordt aangemaakt zonder errors
- ✅ In database: `users.status = 'actief'` (standaard waarde)

**Verwachting**: Standaard waarde 'actief' wordt gebruikt

---

## Test 3: Excel Import

### Test 3.1: Excel Template Download

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Import"
3. Klik op "Download Template"

**Verificatie**:

- ✅ Excel bestand wordt gedownload
- ✅ Excel bevat GEEN kolom "Accountstatus"
- ✅ Alle andere kolommen zijn aanwezig

**Verwachting**: Template bevat geen `accountstatus` kolom

---

### Test 3.2: Excel Import - Basis Test

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Import"
3. Download template
4. Vul template in met minimaal 2 test pelgrims
5. Upload en import

**Verificatie**:

- ✅ Import werkt zonder errors
- ✅ Geen console errors
- ✅ Alle pelgrims worden aangemaakt
- ✅ In database: Alle geïmporteerde pelgrims hebben `users.status = 'actief'` (standaard)
- ✅ Geïmporteerde pelgrims kunnen inloggen

**Verwachting**: Import werkt, alle pelgrims krijgen `users.status = 'actief'`

---

### Test 3.3: Excel Import - Met Accountstatus Kolom (Backwards Compatibility)

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → "Import"
3. Download template
4. Voeg handmatig kolom "Accountstatus" toe aan Excel (voor backwards compatibility test)
5. Vul template in met testdata
6. Upload en import

**Verificatie**:

- ✅ Import werkt (kolom wordt genegeerd)
- ✅ Geen errors door onbekende kolom
- ✅ Pelgrims worden aangemaakt met `users.status = 'actief'` (standaard)

**Verwachting**: Import werkt, onbekende kolom wordt genegeerd

---

## Test 4: Pelgrim Overzicht

### Test 4.1: Pelgrims Lijst Weergave

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims"

**Verificatie**:

- ✅ Lijst wordt getoond zonder errors
- ✅ Geen console errors
- ✅ Alle pelgrims worden getoond
- ✅ Geen TypeScript errors

**Verwachting**: Lijst werkt correct

---

## Test 5: Pelgrim Detail Pagina

### Test 5.1: Detail Pagina Weergave

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims"
3. Klik op een pelgrim

**Verificatie**:

- ✅ Detail pagina wordt getoond
- ✅ "Accountstatus" label is aanwezig
- ✅ Status wordt getoond (uit `users.status`)
- ✅ Status badge heeft correcte kleur (groen voor actief, rood voor inactief)
- ✅ Geen console errors

**Verwachting**: Detail pagina werkt, status wordt correct getoond

---

### Test 5.2: Status Toggle - Actief naar Inactief

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim met status 'actief'
3. Klik op "Account deactiveren" button

**Verificatie**:

- ✅ Button tekst verandert naar "Account activeren"
- ✅ Status badge verandert naar "Inactief" (rood)
- ✅ Geen console errors
- ✅ In database: `users.status = 'inactief'`
- ✅ Pelgrim kan NIET meer inloggen

**Verificatie Login**:

- Probeer in te loggen als deze pelgrim
- Verwachting: Login wordt geweigerd

**Verwachting**: Status wordt geupdate naar 'inactief', toegangscontrole werkt

---

### Test 5.3: Status Toggle - Inactief naar Actief

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim met status 'inactief'
3. Klik op "Account activeren" button

**Verificatie**:

- ✅ Button tekst verandert naar "Account deactiveren"
- ✅ Status badge verandert naar "Actief" (groen)
- ✅ Geen console errors
- ✅ In database: `users.status = 'actief'`
- ✅ Pelgrim kan weer inloggen

**Verificatie Login**:

- Probeer in te loggen als deze pelgrim
- Verwachting: Login werkt

**Verwachting**: Status wordt geupdate naar 'actief', toegangscontrole werkt

---

## Test 6: Toegangscontrole

### Test 6.1: Actieve Pelgrim Kan Inloggen

**Actie**:

1. Maak een pelgrim aan met `users.status = 'actief'`
2. Probeer in te loggen als deze pelgrim

**Verificatie**:

- ✅ Login werkt
- ✅ Pelgrim wordt doorgestuurd naar pelgrim dashboard
- ✅ Geen errors

**Verwachting**: Actieve pelgrim kan inloggen

---

### Test 6.2: Inactieve Pelgrim Kan Niet Inloggen

**Actie**:

1. Maak een pelgrim aan met `users.status = 'inactief'`
2. Probeer in te loggen als deze pelgrim

**Verificatie**:

- ✅ Login wordt geweigerd
- ✅ Error message wordt getoond: "Uw account is niet actief. Neem contact op met de beheerder."
- ✅ Gebruiker wordt uitgelogd

**Verwachting**: Inactieve pelgrim kan niet inloggen

---

### Test 6.3: Pelgrim Wordt Inactief Tijdens Sessie

**Actie**:

1. Log in als pelgrim (status 'actief')
2. In andere browser/tab: Log in als organisator
3. Deactiveer deze pelgrim (zet `users.status = 'inactief'`)
4. In pelgrim browser: Probeer een actie uit te voeren (bijvoorbeeld pagina refresh)

**Verificatie**:

- ⚠️ **BELANGRIJK**: Huidige implementatie controleert status alleen bij login
- ⚠️ Pelgrim kan nog steeds de app gebruiken tot hij uitlogt
- ℹ️ Dit is een bekende beperking (zoals besproken in eerdere conversatie)

**Verwachting**: Status wordt gecheckt bij login, niet tijdens sessie (zoals verwacht)

---

## Test 7: Database Queries

### Test 7.1: Pelgrims Query

**Actie**: Controleer of queries werken zonder `accountstatus`

**Verificatie**:

- ✅ Geen database errors
- ✅ Queries returnen data
- ✅ Geen TypeScript errors

**Verwachting**: Queries werken correct

---

## Test 8: Regression Tests

### Test 8.1: Pelgrim Bewerken

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Bewerk een veld (bijvoorbeeld email)
4. Sla op

**Verificatie**:

- ✅ Wijziging wordt opgeslagen
- ✅ Geen errors
- ✅ Status blijft ongewijzigd (zoals verwacht)

**Verwachting**: Bewerken werkt nog steeds

---

### Test 8.2: Pelgrim Documenten

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Upload een document
4. Verifieer dat document wordt getoond

**Verificatie**:

- ✅ Document wordt geüpload
- ✅ Document wordt getoond
- ✅ Geen errors

**Verwachting**: Document functionaliteit werkt nog steeds

---

### Test 8.3: Pelgrim Notities

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Maak een notitie
4. Verifieer dat notitie wordt getoond

**Verificatie**:

- ✅ Notitie wordt aangemaakt
- ✅ Notitie wordt getoond
- ✅ Geen errors

**Verwachting**: Notitie functionaliteit werkt nog steeds

---

### Test 8.4: Pelgrim Relaties

**Actie**:

1. Log in als organisator
2. Ga naar "Pelgrims" → klik op een pelgrim
3. Voeg een relatie toe
4. Verifieer dat relatie wordt getoond

**Verificatie**:

- ✅ Relatie wordt toegevoegd
- ✅ Relatie wordt getoond
- ✅ Geen errors

**Verwachting**: Relatie functionaliteit werkt nog steeds

---

### Test 8.5: Kamerindeling

**Actie**:

1. Log in als organisator
2. Ga naar een reis → "Kamerindeling"
3. Verifieer dat pelgrims worden getoond
4. Wijs een kamer toe

**Verificatie**:

- ✅ Pelgrims worden getoond
- ✅ Kamer toewijzing werkt
- ✅ Geen errors

**Verwachting**: Kamerindeling functionaliteit werkt nog steeds

---

## Test 9: Edge Cases

### Test 9.1: Pelgrim Zonder User Record

**Actie**: Controleer wat er gebeurt als een pelgrim geen `users` record heeft

**Verificatie**:

- ⚠️ Dit zou niet moeten voorkomen (pelgrims worden altijd met user aangemaakt)
- Als dit voorkomt: Error handling moet correct zijn

**Verwachting**: Geen crashes, correcte error handling

---

### Test 9.2: Meerdere Pelgrims Tegelijk Aanmaken

**Actie**:

1. Log in als organisator
2. Maak snel meerdere pelgrims achter elkaar aan

**Verificatie**:

- ✅ Alle pelgrims worden aangemaakt
- ✅ Geen race conditions
- ✅ Alle pelgrims hebben correcte `users.status`

**Verwachting**: Geen problemen met meerdere requests

---

## Test 10: Console Errors

### Test 10.1: Geen Console Errors

**Actie**: Doorloop alle bovenstaande tests en controleer browser console

**Verificatie**:

- ✅ Geen JavaScript errors
- ✅ Geen TypeScript errors
- ✅ Geen warnings (behalve bekende deprecation warnings)

**Verwachting**: Geen onverwachte errors

---

## Test Resultaten Template

Gebruik dit template om test resultaten bij te houden:

```
Test 1.1: TypeScript Types - ✅ PASS / ❌ FAIL
Test 2.1: Formulier Weergave - ✅ PASS / ❌ FAIL
Test 2.2: Pelgrim Aanmaken - Actief - ✅ PASS / ❌ FAIL
Test 2.3: Pelgrim Aanmaken - Inactief - ✅ PASS / ❌ FAIL
Test 2.4: Pelgrim Aanmaken - Standaard - ✅ PASS / ❌ FAIL
Test 3.1: Excel Template - ✅ PASS / ❌ FAIL
Test 3.2: Excel Import - Basis - ✅ PASS / ❌ FAIL
Test 3.3: Excel Import - Backwards Compatibility - ✅ PASS / ❌ FAIL
Test 4.1: Pelgrims Lijst - ✅ PASS / ❌ FAIL
Test 5.1: Detail Pagina - ✅ PASS / ❌ FAIL
Test 5.2: Status Toggle - Actief naar Inactief - ✅ PASS / ❌ FAIL
Test 5.3: Status Toggle - Inactief naar Actief - ✅ PASS / ❌ FAIL
Test 6.1: Toegangscontrole - Actief - ✅ PASS / ❌ FAIL
Test 6.2: Toegangscontrole - Inactief - ✅ PASS / ❌ FAIL
Test 7.1: Database Queries - ✅ PASS / ❌ FAIL
Test 8.1: Pelgrim Bewerken - ✅ PASS / ❌ FAIL
Test 8.2: Pelgrim Documenten - ✅ PASS / ❌ FAIL
Test 8.3: Pelgrim Notities - ✅ PASS / ❌ FAIL
Test 8.4: Pelgrim Relaties - ✅ PASS / ❌ FAIL
Test 8.5: Kamerindeling - ✅ PASS / ❌ FAIL
Test 9.1: Edge Case - Geen User Record - ✅ PASS / ❌ FAIL
Test 9.2: Meerdere Pelgrims - ✅ PASS / ❌ FAIL
Test 10.1: Console Errors - ✅ PASS / ❌ FAIL
```

---

## Criteria voor Succes

Alle tests moeten **PASS** zijn voordat je doorgaat naar Fase 3 (Database Cleanup):

- ✅ TypeScript compileert zonder errors
- ✅ Pelgrim aanmaken werkt (actief en inactief)
- ✅ Excel import werkt
- ✅ Status toggle werkt
- ✅ Toegangscontrole werkt
- ✅ Geen regression bugs
- ✅ Geen console errors

---

## Als Tests Falen

### TypeScript Errors

- Fix type errors
- Check of alle imports correct zijn
- Verifieer dat `accountstatus` niet meer wordt gebruikt

### Runtime Errors

- Check browser console voor errors
- Check server logs voor errors
- Verifieer database queries

### Logic Errors

- Check of `users.status` correct wordt gezet
- Verifieer dat status toggle werkt
- Test toegangscontrole

---

## Na Succesvolle Tests

Als alle tests **PASS** zijn:

1. ✅ Documenteer eventuele bekende beperkingen
2. ✅ Commit alle wijzigingen
3. ✅ Ga door naar **Fase 3: Database Cleanup**

---

## Tijd Schatting

- **Minimaal**: 1-2 uur (alle tests doorlopen)
- **Aanbevolen**: 2-3 uur (grondig testen + bug fixes)
