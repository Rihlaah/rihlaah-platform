# Database Backup Instructies voor Supabase

## Methode 1: Via Supabase Dashboard (Aanbevolen - Eenvoudigst)

### Stap 1: Ga naar Supabase Dashboard

1. Log in op [https://app.supabase.com](https://app.supabase.com)
2. Selecteer je project

### Stap 2: Ga naar Database Backups

1. Klik op **"Database"** in de linker sidebar
2. Klik op **"Backups"** tab

### Stap 3: Maak een Backup

1. Klik op **"Create backup"** of **"New backup"** button
2. Geef de backup een naam (bijvoorbeeld: `backup-before-remove-accountstatus-YYYY-MM-DD`)
3. Wacht tot de backup is voltooid

### Stap 4: Download de Backup (optioneel)

- Backups worden automatisch opgeslagen door Supabase
- Je kunt de backup downloaden als SQL bestand indien gewenst
- Klik op de backup en selecteer "Download"

**Voordeel**: Eenvoudig, geen command line nodig
**Nadeel**: Je hebt geen directe controle over de backup locatie

---

## Methode 2: Via Supabase CLI (Meer Controle)

### Vereisten

- Supabase CLI geïnstalleerd
- Je bent ingelogd in Supabase CLI

### Stap 1: Check of je ingelogd bent

```bash
supabase projects list
```

Als je niet ingelogd bent:

```bash
supabase login
```

### Stap 2: Link je project

```bash
supabase link --project-ref YOUR_PROJECT_REF
```

Je project ref vind je in Supabase Dashboard → Settings → General → Reference ID

### Stap 3: Maak een backup

```bash
supabase db dump -f backup-before-remove-accountstatus-$(date +%Y-%m-%d).sql
```

Dit maakt een SQL dump bestand in de huidige directory.

**Voordeel**: Volledige controle, backup lokaal opgeslagen
**Nadeel**: Vereist Supabase CLI installatie

---

## Methode 3: Via pg_dump (Direct Database Connectie)

### Vereisten

- PostgreSQL client tools geïnstalleerd (`pg_dump`)
- Database connection string van Supabase

### Stap 1: Haal connection string op

1. Ga naar Supabase Dashboard → Settings → Database
2. Scroll naar "Connection string"
3. Kopieer de "URI" connection string (of gebruik "Connection pooling")

### Stap 2: Maak backup met pg_dump

```bash
pg_dump "postgresql://postgres:[YOUR-PASSWORD]@[YOUR-PROJECT-REF].supabase.co:5432/postgres" > backup-before-remove-accountstatus-$(date +%Y-%m-%d).sql
```

**Let op**: Vervang:

- `[YOUR-PASSWORD]` met je database wachtwoord
- `[YOUR-PROJECT-REF]` met je project reference ID

**Voordeel**: Directe database dump, volledige controle
**Nadeel**: Vereist PostgreSQL tools en database credentials

---

## Methode 4: Via Supabase Dashboard - Point-in-Time Recovery (PITR)

Supabase biedt automatische backups met Point-in-Time Recovery voor betalende plannen.

### Stap 1: Check je plan

1. Ga naar Supabase Dashboard → Settings → Billing
2. Check of je een plan hebt met PITR (meestal Pro plan of hoger)

### Stap 2: Gebruik PITR

- Backups worden automatisch gemaakt
- Je kunt naar elk punt in de tijd terugkeren
- Ga naar Database → Backups om beschikbare restore points te zien

**Voordeel**: Automatisch, geen handmatige actie nodig
**Nadeel**: Alleen beschikbaar voor betalende plannen

---

## Aanbeveling

Voor deze taak raad ik **Methode 1 (Supabase Dashboard)** aan omdat:

- ✅ Eenvoudig en snel
- ✅ Geen extra tools nodig
- ✅ Backup wordt bewaard door Supabase
- ✅ Je kunt altijd terugkeren naar deze backup

---

## Verificatie

Na het maken van de backup, verifieer dat deze succesvol is:

1. **Via Dashboard**: Check of de backup verschijnt in de Backups lijst
2. **Via CLI**: Check of het SQL bestand bestaat en niet leeg is:
   ```bash
   ls -lh backup-*.sql
   ```
3. **Via pg_dump**: Check of het bestand bestaat en een redelijke grootte heeft:
   ```bash
   ls -lh backup-*.sql
   ```

---

## Restore Instructies (voor het geval dat)

### Via Supabase Dashboard

1. Ga naar Database → Backups
2. Selecteer de backup
3. Klik op "Restore" of "Restore to this point"

### Via Supabase CLI

```bash
supabase db reset
psql -f backup-before-remove-accountstatus-YYYY-MM-DD.sql
```

### Via psql

```bash
psql "postgresql://postgres:[PASSWORD]@[PROJECT-REF].supabase.co:5432/postgres" < backup-before-remove-accountstatus-YYYY-MM-DD.sql
```

---

## Best Practices

1. **Geef backups duidelijke namen**: Bijvoorbeeld `backup-before-remove-accountstatus-2025-01-15`
2. **Maak backups voor grote wijzigingen**: Altijd voor database schema wijzigingen
3. **Test restore procedure**: Verifieer dat je weet hoe je een backup terugzet
4. **Bewaar backups op veilige locatie**: Niet alleen in Supabase, maar ook lokaal of in cloud storage
5. **Documenteer**: Noteer wanneer en waarom je een backup hebt gemaakt
