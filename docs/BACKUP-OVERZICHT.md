# Database Backup Overzicht

## Wat wordt er allemaal in de backup opgeslagen?

Een volledige backup van Rihlaah MVP bevat de volgende componenten:

### 1. Database Schema en Data ✅

**Wat wordt gebackupt:**

- Alle database tabellen (schema definitie)
- Alle data in de tabellen
- Database constraints (primary keys, foreign keys, unique constraints)
- Indexen voor performance
- Triggers en functies
- Row Level Security (RLS) policies
- Database extensies en configuratie

**Belangrijke tabellen die worden gebackupt:**

- `users` - Gebruikers accounts
- `organisaties` - Organisaties
- `pilgrims` - Pelgrims data
- `guides` - Begeleiders
- `trips` - Reizen
- `trip_pilgrims` - Koppeling tussen reizen en pelgrims
- `pilgrim_notes` - Notities over pelgrims
- `pilgrim_documents` - Documenten metadata
- `pilgrim_relationships` - Relaties tussen pelgrims
- `activiteiten` - Activiteiten
- `groups` - Groepen
- `room_management` - Kamer toewijzingen
- `room_type_counts` - Kamer type tellingen
- En alle andere tabellen in de database

**Wat wordt NIET automatisch gebackupt:**

- Database gebruikers en rollen (worden beheerd door Supabase)
- Connection pooling configuratie
- Database performance metrics

### 2. Storage Buckets 📁

**Storage buckets die gebackupt moeten worden:**

#### `pilgrim-photos`

- Profielfoto's van pelgrims
- Formaten: JPEG, JPG, PNG, WebP
- Max grootte: 5MB per bestand
- Publiek toegankelijk

#### `pilgrim-documents`

- Documenten van pelgrims (passport, visa, etc.)
- Formaten: PDF, Word, Excel, images
- Max grootte: 10MB per bestand
- Publiek toegankelijk

#### `guide-photos`

- Profielfoto's van begeleiders
- Formaten: JPEG, JPG, PNG, WebP
- Publiek toegankelijk

#### `guide-documents`

- Documenten van begeleiders
- Formaten: PDF, Word, Excel, images

#### `note-attachments`

- Bijlagen bij pelgrim notities
- Diverse bestandstypen

**⚠️ Belangrijk:** Storage backups moeten handmatig worden gedaan via Supabase Dashboard of via de Storage API.

### 3. Git Informatie 📝

**Wat wordt opgeslagen:**

- Huidige branch naam
- Commit hash (exacte versie van de code)
- Commit message
- Git status (modified files, untracked files)
- Laatste 10 commits

**Waarom belangrijk:**

- Hiermee kun je exact zien welke code versie bij deze backup hoort
- Makkelijk terugkeren naar dezelfde code staat als de backup

### 4. Configuratie Bestanden ⚙️

**Wat wordt gebackupt:**

- `.supabase/config.json` - Supabase project configuratie
- `package.json` - NPM dependencies
- `next.config.ts` - Next.js configuratie
- `tsconfig.json` - TypeScript configuratie
- `database-schema.sql` - Database schema definitie (indien aanwezig)

**Waarom belangrijk:**

- Zorgt dat je dezelfde project setup kunt herstellen
- Dependencies versies zijn bekend
- Configuratie wijzigingen zijn gedocumenteerd

## Hoe maak je een backup?

### Optie 1: Automatisch Script (Aanbevolen)

```bash
# Voer het backup script uit vanuit de project root
./scripts/create-full-backup.sh
```

Dit script doet automatisch:

- ✅ Database backup via Supabase CLI
- ✅ Git informatie opslaan
- ✅ Configuratie bestanden kopiëren
- ✅ Backup structuur aanmaken
- ⚠️ Storage backup moet handmatig (zie instructies in output)

### Optie 2: Supabase Dashboard (Eenvoudigst)

1. Ga naar [Supabase Dashboard](https://app.supabase.com)
2. Selecteer je project
3. Ga naar **Database** > **Backups**
4. Klik op **"Create backup"** of **"New backup"**
5. Geef een duidelijke naam (bijv. `backup-before-major-changes-2025-01-15`)
6. Wacht tot backup voltooid is

**Voordelen:**

- ✅ Eenvoudig, geen command line nodig
- ✅ Backup wordt bewaard door Supabase
- ✅ Automatische verificatie

**Nadelen:**

- ⚠️ Storage moet apart worden gebackupt
- ⚠️ Git info en configuratie niet automatisch

### Optie 3: Supabase CLI

```bash
# Zorg dat je ingelogd bent
supabase login

# Link je project (als nog niet gelinkt)
supabase link --project-ref YOUR_PROJECT_REF

# Maak database backup
supabase db dump -f backup-$(date +%Y-%m-%d).sql
```

### Optie 4: pg_dump (Direct Database Connectie)

```bash
# Haal connection string op uit Supabase Dashboard
# Settings > Database > Connection string > URI

pg_dump "postgresql://postgres:[PASSWORD]@[PROJECT-REF].supabase.co:5432/postgres" > backup.sql
```

## Backup Structuur

Na het uitvoeren van het backup script krijg je deze structuur:

```
backups/
└── backup-before-major-changes-YYYYMMDD_HHMMSS/
    ├── database/
    │   ├── supabase-backup-YYYYMMDD_HHMMSS.sql  # Volledige database dump
    │   └── database-schema-YYYYMMDD_HHMMSS.sql   # Schema definitie
    ├── storage/
    │   ├── pilgrim-photos/          # Handmatig te downloaden
    │   ├── pilgrim-documents/        # Handmatig te downloaden
    │   ├── guide-photos/             # Handmatig te downloaden
    │   ├── guide-documents/          # Handmatig te downloaden
    │   └── note-attachments/        # Handmatig te downloaden
    ├── config/
    │   ├── config.json
    │   ├── package.json
    │   ├── next.config.ts
    │   └── tsconfig.json
    ├── git-info.txt                 # Git informatie
    └── BACKUP-SUMMARY.md            # Backup samenvatting
```

## Storage Backup Instructies

Storage backups moeten handmatig worden gedaan:

### Via Supabase Dashboard:

1. Ga naar **Storage** in Supabase Dashboard
2. Voor elke bucket:
   - Klik op de bucket naam
   - Selecteer alle bestanden (of gebruik bulk select)
   - Klik op **"Download"** of **"Download all"**
   - Sla op in `backups/[backup-name]/storage/[bucket-name]/`

### Via Supabase Storage API (Programmatisch):

Je kunt een script maken om alle bestanden te downloaden via de Storage API. Dit is handig voor grote hoeveelheden bestanden.

## Verificatie

Na het maken van een backup, verifieer altijd:

1. **Database backup:**
   - Bestand bestaat en is niet leeg
   - Bestandsgrootte is redelijk (niet 0 bytes)
   - Bevat CREATE TABLE statements
   - Bevat data (INSERT of COPY statements)

2. **Storage backup:**
   - Alle buckets zijn gedownload
   - Bestandsgrootte komt overeen met origineel
   - Belangrijke bestanden zijn aanwezig

3. **Git info:**
   - Branch naam is correct
   - Commit hash is aanwezig

4. **Configuratie:**
   - Belangrijke config bestanden zijn aanwezig

Gebruik het verificatie script:

```bash
./verify-backup.sh backups/[backup-name]/database/supabase-backup-*.sql
```

## Restore Instructies

### Database Restore

#### Via Supabase Dashboard:

1. Ga naar **Database** > **Backups**
2. Selecteer de backup
3. Klik op **"Restore"** of **"Restore to this point"**

#### Via Supabase CLI:

```bash
# Reset database (LET OP: dit verwijdert alle data!)
supabase db reset

# Restore backup
psql -f backups/[backup-name]/database/supabase-backup-*.sql
```

#### Via psql:

```bash
psql "postgresql://postgres:[PASSWORD]@[PROJECT-REF].supabase.co:5432/postgres" < backup.sql
```

### Storage Restore

1. Ga naar Supabase Dashboard > Storage
2. Voor elke bucket:
   - Klik op de bucket
   - Upload de gebackupte bestanden
   - Of gebruik de Storage API om programmatisch te uploaden

### Code Restore

```bash
# Checkout de juiste commit
git checkout [commit-hash]

# Of checkout de branch
git checkout [branch-name]
```

## Best Practices

1. **Maak altijd een backup voor grote wijzigingen:**
   - Database schema wijzigingen
   - Data migraties
   - Grote code refactoring

2. **Geef backups duidelijke namen:**
   - Bijvoorbeeld: `backup-before-remove-accountstatus-2025-01-15`
   - Beschrijft wat er gaat gebeuren

3. **Bewaar backups op meerdere locaties:**
   - Lokaal (in project)
   - Cloud storage (Google Drive, Dropbox, etc.)
   - Supabase Dashboard (automatisch)

4. **Test restore procedure:**
   - Verifieer dat je weet hoe je een backup terugzet
   - Test op een test database voordat je op productie werkt

5. **Documenteer:**
   - Noteer wanneer en waarom je een backup hebt gemaakt
   - Noteer belangrijke wijzigingen die volgen

6. **Verifieer backups:**
   - Check altijd of de backup succesvol is
   - Test of je de backup kunt restoren

## Veelgestelde Vragen

### Worden RLS policies ook gebackupt?

Ja, RLS policies zijn onderdeel van het database schema en worden automatisch meegenomen in de backup.

### Worden database functies en triggers gebackupt?

Ja, alle database functies, triggers, en stored procedures worden meegenomen.

### Hoe groot wordt een backup?

Dit hangt af van:

- Aantal records in tabellen
- Aantal bestanden in storage
- Database schema complexiteit

Typisch: enkele MB tot enkele GB voor een volledige backup.

### Hoe lang duurt een backup?

- Database backup: 1-5 minuten (afhankelijk van database grootte)
- Storage backup: Variabel (afhankelijk van aantal bestanden)

### Kan ik een backup automatisch maken?

Ja, je kunt:

- Supabase automatische backups gebruiken (betalende plannen)
- Een cronjob instellen om regelmatig backups te maken
- GitHub Actions gebruiken voor geautomatiseerde backups

### Wat als mijn backup te groot is?

- Gebruik compressie: `pg_dump | gzip > backup.sql.gz`
- Backup alleen belangrijke tabellen (selectieve backup)
- Gebruik Supabase Dashboard backup (geoptimaliseerd)

## Contact & Hulp

Als je problemen hebt met backups:

1. Check de backup documentatie: `database-backup-instructies.md`
2. Verifieer met: `./verify-backup.sh [backup-file]`
3. Check Supabase Dashboard voor automatische backups
4. Raadpleeg Supabase documentatie voor storage backups
