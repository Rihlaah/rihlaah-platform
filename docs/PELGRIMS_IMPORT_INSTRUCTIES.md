# Instructies voor Pelgrim Import via Excel (XLSX)

Dit document beschrijft hoe je pelgrimgegevens kunt voorbereiden en importeren met behulp van het `pelgrims-import-template.xlsx` bestand.

## 1. Doel van het template

Het `pelgrims-import-template.xlsx` bestand is ontworpen om een gestructureerde manier te bieden voor het invoeren van pelgrimgegevens, die later kunnen worden geïmporteerd in het Rihlaah-systeem. Dit zorgt voor consistentie en minimaliseert fouten tijdens het importproces.

## 2. Hoe het template te gebruiken

### Stap 1: Download het template

1. Navigeer naar een reis in het Rihlaah systeem
2. Klik op de "Importeren" knop in de Pelgrims sectie
3. Klik op "Download Excel Template"
4. Het bestand `pelgrims-import-template.xlsx` wordt gedownload

### Stap 2: Open het template

1. Open het bestand in Microsoft Excel, Google Sheets, of een vergelijkbaar spreadsheetprogramma
2. Je ziet een werkblad met de naam "Pelgrims"
3. Rij 1 bevat de kolomnamen (headers)
4. Rij 2-4 bevatten voorbeelddata ter referentie

### Stap 3: Vul pelgrimgegevens in

1. **Verwijder of overschrijf** de voorbeelddata (rijen 2-4)
2. Voeg voor elke pelgrim een nieuwe rij toe
3. Vul de kolommen in volgens de specificaties hieronder

### Stap 4: Upload het bestand

1. Sla het bestand op als `.xlsx` formaat
2. Ga terug naar de reis in Rihlaah
3. Klik op "Importeren" in de Pelgrims sectie
4. Selecteer je ingevulde Excel bestand
5. Klik op "Importeren"

## 3. Kolom Specificaties

### Persoonsgegevens (6 kolommen)

| Kolom           | Verplicht | Type  | Voorbeeld                                             | Opmerkingen         |
| --------------- | --------- | ----- | ----------------------------------------------------- | ------------------- |
| `voornaam`      | ✅ Ja     | Tekst | Mohamed                                               | -                   |
| `achternaam`    | ✅ Ja     | Tekst | Ahmed                                                 | -                   |
| `geboortedatum` | Nee       | Datum | 1985-03-15                                            | Formaat: YYYY-MM-DD |
| `nationaliteit` | Nee       | Tekst | Nederlandse                                           | -                   |
| `geslacht`      | Nee       | Keuze | man, vrouw                                            | Alleen deze opties  |
| `voorkeurstaal` | Nee       | Keuze | Nederlands, Arabisch (darija), Arabisch(فصحى), Engels | Hoofdlettergevoelig |

### Contactgegevens (5 kolommen)

| Kolom        | Verplicht | Type  | Voorbeeld         | Opmerkingen                   |
| ------------ | --------- | ----- | ----------------- | ----------------------------- |
| `email`      | ✅ Ja     | Email | mohamed@email.com | Uniek, gebruikt voor inloggen |
| `mobiel`     | Nee       | Tekst | 0612345678        | -                             |
| `adres`      | Nee       | Tekst | Hoofdstraat 123   | -                             |
| `postcode`   | Nee       | Tekst | 1234AB            | -                             |
| `woonplaats` | Nee       | Tekst | Amsterdam         | -                             |

### Noodcontact (3 kolommen)

| Kolom                 | Verplicht | Type  | Voorbeeld                                       | Opmerkingen |
| --------------------- | --------- | ----- | ----------------------------------------------- | ----------- |
| `noodcontact_relatie` | Nee       | Keuze | Partner, Ouder, Kind, Broer/Zus, Vriend, Anders | -           |
| `noodcontact_naam`    | Nee       | Tekst | Fatima Ahmed                                    | -           |
| `noodcontact_mobiel`  | Nee       | Tekst | 0687654321                                      | -           |

### Reisdocumenten (4 kolommen)

| Kolom                  | Verplicht | Type  | Voorbeeld                                    | Opmerkingen                                           |
| ---------------------- | --------- | ----- | -------------------------------------------- | ----------------------------------------------------- |
| `paspoortnummer`       | Nee       | Tekst | NL1234567                                    | -                                                     |
| `paspoort_vervaldatum` | Nee       | Datum | 2028-12-31                                   | Formaat: YYYY-MM-DD                                   |
| `visum_status`         | Nee       | Keuze | Geldig, Verlopen, Aangevraagd, Nog aanvragen | Hoofdlettergevoelig                                   |
| `visum_vervaldatum`    | Nee       | Datum | 2026-06-30                                   | Formaat: YYYY-MM-DD, alleen als visum geldig/verlopen |

### Medische & Bijzondere Behoeften (2 kolommen)

| Kolom                   | Verplicht | Type   | Voorbeeld       | Opmerkingen           |
| ----------------------- | --------- | ------ | --------------- | --------------------- |
| `medische_aandoeningen` | Nee       | Tekst  | Diabetes type 2 | Vrij tekstveld        |
| `rolstoel`              | Nee       | Ja/Nee | ja, nee         | Hoofdletterongevoelig |

### Account (1 kolom)

| Kolom           | Verplicht | Type  | Voorbeeld        | Opmerkingen       |
| --------------- | --------- | ----- | ---------------- | ----------------- |
| `accountstatus` | Nee       | Keuze | Actief, Inactief | Standaard: Actief |

### Kamerindeling (3 kolommen)

| Kolom                 | Verplicht | Type   | Voorbeeld                          | Opmerkingen                          |
| --------------------- | --------- | ------ | ---------------------------------- | ------------------------------------ |
| `booking_number`      | Nee       | Tekst  | BOOK001, FAMILY_SMITH_2025         | Koppelt co-bookers samen             |
| `co_bookers_together` | Nee       | Ja/Nee | ja, nee                            | Of co-bookers samen in kamers willen |
| `room_type_booked`    | Nee       | Keuze  | 2-persoons, 3-persoons, 4-persoons | Het geboekte kamertype               |

## 4. Kamerindeling Functionaliteit

De nieuwe kamerindeling velden maken het mogelijk om automatische kamerindeling te gebruiken:

### Booking Number

- **Doel**: Koppelt pelgrims die samen hebben geboekt
- **Gebruik**: Alle pelgrims met dezelfde `booking_number` behoren tot dezelfde boeking
- **Voorbeelden**:
  - `BOOK001` voor een familie
  - `FAMILY_SMITH_2025` voor de Smith familie
  - `GROUP_A` voor een vriendengroep

### Co-bookers Together

- **Doel**: Bepaalt of co-bookers samen in kamers willen
- **Waarden**:
  - `ja` - Co-bookers willen samen in kamers (gemengd geslacht toegestaan binnen boeking)
  - `nee` - Co-bookers willen apart in kamers (gescheiden op geslacht)
- **Standaard**: `nee` als leeg gelaten

### Room Type Booked

- **Doel**: Het kamertype dat de pelgrim heeft geboekt
- **Waarden**:
  - `2-persoons` - Voor 2 personen
  - `3-persoons` - Voor 3 personen
  - `4-persoons` - Voor 4 personen
- **Belangrijk**: Dit bepaalt de capaciteit van de kamer, niet het aantal pelgrims

### Voorbeelden van Kamerindeling

**Familie die samen wil (4 personen):**

```
booking_number: FAMILY_SMITH_2025
co_bookers_together: ja
room_type_booked: 2-persoons (voor alle 4 personen)
```

→ Resultaat: 2 kamers van 2-persoons, familie bij elkaar

**Vrienden die apart willen (3 personen):**

```
booking_number: FRIENDS_GROUP_A
co_bookers_together: nee
room_type_booked: 3-persoons (voor alle 3 personen)
```

→ Resultaat: 1 kamer van 3-persoons, gescheiden op geslacht

## 5. Automatisch Gegenereerde Velden

De volgende velden worden **automatisch** aangemaakt tijdens de import:

- **Auth User ID**: Uniek gebruikers-ID voor authenticatie
- **Pilgrim ID**: Uniek pelgrim-ID in de database
- **Wachtwoord**: `TempPassword123!` (pelgrim moet dit bij eerste login wijzigen)
- **Organisatie ID**: Automatisch gekoppeld aan jouw organisatie
- **Trip Koppeling**: Automatisch gekoppeld aan de reis waaruit je importeert
- **Profielfoto URL**: Standaard placeholder (kan later worden aangepast)
- **App Versie**: Wordt ingesteld bij eerste inlog
- **Documentverificatie**: Standaard "In afwachting"
- **Laatste App Login**: Wordt bijgewerkt bij elke inlog

## 6. Datumformaten

### Excel Datums

- Excel kan datums weergeven in verschillende formaten (bijv. 15-3-1985, 15/03/1985)
- Het systeem converteert deze automatisch naar het juiste formaat

### Handmatige Invoer

- Als je datums als tekst invoert, gebruik dan **YYYY-MM-DD** formaat
- Bijvoorbeeld: `1985-03-15` voor 15 maart 1985
- Verkeerde formaten worden **niet** geaccepteerd en resulteren in een foutmelding

## 7. Veelgemaakte Fouten en Hoe Ze Te Corrigeren

### Fout 1: "Voornaam, achternaam en email zijn verplicht"

**Oplossing**: Zorg ervoor dat elke rij deze drie velden bevat.

### Fout 2: "Auth error: A user with this email address has already been registered"

**Oplossing**: Dit emailadres is al in gebruik. Wijzig het emailadres of verwijder de duplicaat rij.

### Fout 3: "Database error: invalid input syntax for type date"

**Oplossing**: Controleer de datumformaten. Gebruik `YYYY-MM-DD` of Excel datums.

### Fout 4: Geslacht/Voorkeurstaal niet herkend

**Oplossing**: Controleer spelling en hoofdletters. Gebruik exact de opties zoals vermeld in kolom specificaties.

### Fout 5: "Rolstoel" veld werkt niet

**Oplossing**: Gebruik `ja` of `nee` (kleine letters). Andere waarden zoals `Yes`, `1`, of `waar` worden wel geaccepteerd maar `ja`/`nee` is het meest betrouwbaar.

## 8. Import Resultaten

Na het uploaden zie je een overzicht:

- ✅ **Succesvol geïmporteerd**: Lijst van pelgrims die zijn toegevoegd
- ❌ **Fouten**: Lijst van rijen met fouten en de foutmelding

### Bij volledige succes:

- De modal sluit automatisch na 2 seconden
- De pelgrimlijst wordt ververst
- Alle pelgrims zijn gekoppeld aan de reis

### Bij fouten:

- De modal blijft open
- Corrigeer de fouten in je Excel bestand
- Upload het bestand opnieuw

## 9. Na Succesvolle Import

### Wat gebeurt er automatisch?

1. **User Account**: Elk geïmporteerde pelgrim krijgt een volwaardig gebruikersaccount
2. **Inloggegevens**: Email + `TempPassword123!`
3. **Profiel**: Compleet profiel met alle ingevoerde gegevens
4. **Reis Koppeling**: Automatisch gekoppeld aan de reis
5. **Email Notificatie**: (Toekomstige functionaliteit) Pelgrim ontvangt welkomstmail

### Wat moet je nog doen?

1. ✅ Controleer of alle pelgrims in de lijst staan
2. ✅ Wijs pelgrims toe aan groepen (indien van toepassing)
3. ✅ Informeer pelgrims over hun inloggegevens
4. ✅ Instrueer pelgrims om hun wachtwoord te wijzigen bij eerste inlog
5. ✅ Upload eventuele documenten (paspoort, visum, etc.) per pelgrim

## 10. Tips voor Efficiënt Gebruik

1. **Gebruik het voorbeeldbestand**: Begin met het template en overschrijf de voorbeelden
2. **Test met 1-2 pelgrims**: Test eerst met een klein bestand voordat je alle data importeert
3. **Backup je data**: Bewaar een kopie van je Excel bestand
4. **Consistente invoer**: Gebruik altijd dezelfde spellingen voor plaatsnamen, nationaliteiten, etc.
5. **Verificatie achteraf**: Controleer na import of alle gegevens correct zijn overgenomen

## 11. Ondersteuning

Bij problemen of vragen:

- Controleer eerst deze instructies en de veelgemaakte fouten
- Controleer de foutmeldingen bij een mislukte import
- Neem contact op met je accountmanager voor technische ondersteuning

---

**Versie**: 1.0  
**Laatst bijgewerkt**: Oktober 2025  
**Voor vragen**: support@rihlaah.nl
