# Pelgrims Import Instructies

## Template Bestand
Gebruik het bestand `pelgrims-import-template.csv` als template voor het importeren van pelgrims.

## Kolom Beschrijvingen

### Persoonsgegevens
- **voornaam** (verplicht): Voornaam van de pelgrim
- **achternaam** (verplicht): Achternaam van de pelgrim
- **geboortedatum** (verplicht): Geboortedatum in formaat YYYY-MM-DD (bijv. 1985-03-15)
- **nationaliteit** (verplicht): Nationaliteit (bijv. Nederlandse, Marokkaanse)
- **geslacht** (verplicht): man of vrouw
- **voorkeurstaal** (verplicht): Nederlands, Arabisch (darija), Arabisch(فصحى), of Engels

### Contactgegevens
- **email** (verplicht): E-mailadres van de pelgrim
- **mobiel** (verplicht): Mobiel telefoonnummer
- **adres** (verplicht): Straat en huisnummer
- **postcode** (verplicht): Postcode
- **woonplaats** (verplicht): Woonplaats

### Noodcontact
- **noodcontact_relatie** (verplicht): Relatie tot noodcontact (bijv. Partner, Broer/Zus, Vader, Moeder)
- **noodcontact_naam** (verplicht): Volledige naam van noodcontact
- **noodcontact_mobiel** (verplicht): Mobiel nummer van noodcontact

### Reisdocumenten
- **paspoortnummer** (verplicht): Paspoortnummer
- **paspoort_vervaldatum** (verplicht): Vervaldatum paspoort in formaat YYYY-MM-DD
- **visum_status** (verplicht): Geldig, Verlopen, Aangevraagd, of Nog aanvragen
- **visum_vervaldatum** (optioneel): Vervaldatum visum in formaat YYYY-MM-DD (alleen als visum geldig of aangevraagd is)

### Medische & Bijzondere Behoeften
- **medische_aandoeningen** (optioneel): Medische aandoeningen of beperkingen (laat leeg als geen)
- **rolstoel** (verplicht): ja of nee

### Account
- **accountstatus** (verplicht): Actief of Inactief

## Belangrijk

### Datumformaat
- Alle datums moeten in het formaat **YYYY-MM-DD** zijn (bijv. 2025-12-31)
- Gebruik een minteken (-) als scheidingsteken

### Geslacht
- Alleen kleine letters: **man** of **vrouw**

### Visum Status
- Exacte waarden: **Geldig**, **Verlopen**, **Aangevraagd**, of **Nog aanvragen**

### Rolstoel
- Alleen kleine letters: **ja** of **nee**

### Accountstatus
- Hoofdletter aan het begin: **Actief** of **Inactief**

### Voorkeurstaal
- Exacte waarden: **Nederlands**, **Arabisch (darija)**, **Arabisch(فصحى)**, of **Engels**

## Automatisch Gegenereerd

De volgende velden worden automatisch gegenereerd bij import:
- **id**: Unieke identifier
- **auth_user_id**: Koppeling met authenticatie
- **organisatie_id**: Wordt gekoppeld aan de organisatie die de import uitvoert
- **registratiedatum**: Wordt automatisch ingesteld op importdatum
- **verificatiestatus_documenten**: Wordt ingesteld op "Incompleet"
- **appversie**: Wordt ingesteld op "1.0.1"
- **created_at**: Aanmaakdatum
- **updated_at**: Laatste wijzigingsdatum

## Wachtwoord

Voor elke geïmporteerde pelgrim wordt automatisch een tijdelijk wachtwoord aangemaakt:
- Standaard wachtwoord: **TempPassword123!**
- Pelgrims moeten hun wachtwoord wijzigen bij eerste login

## Voorbeeld

Zie de voorbeeldrijen in `pelgrims-import-template.csv` voor correcte formatting.

## Excel Gebruik

1. Open `pelgrims-import-template.csv` in Excel
2. Verwijder de voorbeeldrijen (behoud de kolomkoppen!)
3. Vul je eigen pelgrim data in
4. Sla op als CSV (Comma delimited)
5. Upload het bestand via de import functie in Rihlaah

## Veelvoorkomende Fouten

❌ **Fout**: Datum in formaat 15-03-1985  
✅ **Correct**: 1985-03-15

❌ **Fout**: Geslacht "Man" (hoofdletter)  
✅ **Correct**: "man" (kleine letters)

❌ **Fout**: Rolstoel "Ja" of "Nee"  
✅ **Correct**: "ja" of "nee" (kleine letters)

❌ **Fout**: Lege verplichte velden  
✅ **Correct**: Alle verplichte velden moeten gevuld zijn

