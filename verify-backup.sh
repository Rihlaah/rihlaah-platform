#!/bin/bash

# Script om Supabase backup te verifiëren

echo "=== Supabase Backup Verificatie ==="
echo ""

# Accepteer bestandspad als argument, of zoek in huidige directory
if [ -n "$1" ]; then
    BACKUP_FILE="$1"
    if [ ! -f "$BACKUP_FILE" ]; then
        echo "❌ Bestand niet gevonden: $BACKUP_FILE"
        exit 1
    fi
else
    # Zoek het meest recente backup bestand in huidige directory
    BACKUP_FILE=$(ls -t *.sql 2>/dev/null | head -1)
    
    if [ -z "$BACKUP_FILE" ]; then
        echo "❌ Geen SQL backup bestand gevonden in de huidige directory"
        echo ""
        echo "Gebruik: ./verify-backup.sh /pad/naar/backup.sql"
        echo "   Of:   ./verify-backup.sh ~/Downloads/backup.sql"
        exit 1
    fi
fi

echo "📁 Backup bestand: $BACKUP_FILE"
echo ""

# 1. Check bestandsgrootte
FILE_SIZE=$(ls -lh "$BACKUP_FILE" | awk '{print $5}')
FILE_SIZE_BYTES=$(stat -f%z "$BACKUP_FILE" 2>/dev/null || stat -c%s "$BACKUP_FILE" 2>/dev/null)

echo "1️⃣ Bestandsgrootte: $FILE_SIZE ($FILE_SIZE_BYTES bytes)"

if [ "$FILE_SIZE_BYTES" -lt 1000 ]; then
    echo "   ⚠️  WAARSCHUWING: Backup is zeer klein (< 1KB). Dit kan betekenen dat de backup niet compleet is."
elif [ "$FILE_SIZE_BYTES" -lt 10000 ]; then
    echo "   ⚠️  WAARSCHUWING: Backup is klein (< 10KB). Controleer of alle tabellen zijn meegenomen."
else
    echo "   ✅ Bestandsgrootte lijkt redelijk"
fi
echo ""

# 2. Check of bestand niet leeg is
if [ ! -s "$BACKUP_FILE" ]; then
    echo "❌ FOUT: Backup bestand is leeg!"
    exit 1
else
    echo "✅ Backup bestand is niet leeg"
fi
echo ""

# 3. Check of het een geldig SQL bestand is
echo "2️⃣ SQL Syntax Check:"
if head -1 "$BACKUP_FILE" | grep -q "PostgreSQL\|COPY\|CREATE\|INSERT\|SET\|--" 2>/dev/null; then
    echo "   ✅ Bestand lijkt een geldig SQL bestand te zijn"
else
    echo "   ⚠️  WAARSCHUWING: Bestand lijkt mogelijk geen geldig SQL te zijn"
fi
echo ""

# 4. Check op belangrijke SQL statements
echo "3️⃣ Belangrijke SQL Statements:"
CREATE_TABLES=$(grep -c "CREATE TABLE" "$BACKUP_FILE" 2>/dev/null || echo "0")
INSERT_STATEMENTS=$(grep -c "INSERT INTO" "$BACKUP_FILE" 2>/dev/null || echo "0")
COPY_STATEMENTS=$(grep -c "COPY " "$BACKUP_FILE" 2>/dev/null || echo "0")

echo "   - CREATE TABLE statements: $CREATE_TABLES"
echo "   - INSERT INTO statements: $INSERT_STATEMENTS"
echo "   - COPY statements: $COPY_STATEMENTS"

if [ "$CREATE_TABLES" -eq 0 ] && [ "$INSERT_STATEMENTS" -eq 0 ] && [ "$COPY_STATEMENTS" -eq 0 ]; then
    echo "   ⚠️  WAARSCHUWING: Geen CREATE TABLE, INSERT of COPY statements gevonden!"
else
    echo "   ✅ SQL statements gevonden"
fi
echo ""

# 5. Check op belangrijke tabellen
echo "4️⃣ Belangrijke Tabellen Check:"
IMPORTANT_TABLES=("pilgrims" "users" "guides" "trips" "organisaties")
FOUND_TABLES=0

for table in "${IMPORTANT_TABLES[@]}"; do
    if grep -qi "CREATE TABLE.*$table\|COPY.*$table\|INSERT INTO.*$table" "$BACKUP_FILE" 2>/dev/null; then
        echo "   ✅ Tabel '$table' gevonden"
        FOUND_TABLES=$((FOUND_TABLES + 1))
    else
        echo "   ⚠️  Tabel '$table' NIET gevonden"
    fi
done

if [ "$FOUND_TABLES" -eq "${#IMPORTANT_TABLES[@]}" ]; then
    echo "   ✅ Alle belangrijke tabellen zijn aanwezig"
elif [ "$FOUND_TABLES" -gt 0 ]; then
    echo "   ⚠️  WAARSCHUWING: Niet alle belangrijke tabellen zijn gevonden ($FOUND_TABLES/${#IMPORTANT_TABLES[@]})"
else
    echo "   ❌ FOUT: Geen belangrijke tabellen gevonden!"
fi
echo ""

# 6. Check op accountstatus kolom (relevant voor deze taak)
echo "5️⃣ Accountstatus Kolom Check:"
if grep -qi "accountstatus" "$BACKUP_FILE" 2>/dev/null; then
    ACCOUNTSTATUS_COUNT=$(grep -ci "accountstatus" "$BACKUP_FILE" 2>/dev/null || echo "0")
    echo "   ✅ 'accountstatus' kolom gevonden ($ACCOUNTSTATUS_COUNT keer)"
    echo "   ℹ️  Dit is goed - we willen deze kolom in de backup hebben voordat we hem verwijderen"
else
    echo "   ⚠️  'accountstatus' kolom NIET gevonden"
    echo "   ℹ️  Dit kan betekenen dat de kolom al verwijderd is, of dat de backup niet compleet is"
fi
echo ""

# 7. Check op errors in het bestand
echo "6️⃣ Error Check:"
if grep -qi "ERROR\|FATAL\|WARNING" "$BACKUP_FILE" 2>/dev/null; then
    ERROR_COUNT=$(grep -ci "ERROR\|FATAL\|WARNING" "$BACKUP_FILE" 2>/dev/null || echo "0")
    echo "   ⚠️  WAARSCHUWING: Mogelijke errors gevonden ($ERROR_COUNT keer)"
    echo "   Bekijk de backup voor details"
else
    echo "   ✅ Geen duidelijke errors gevonden"
fi
echo ""

# 8. Check bestandsintegriteit (basis check)
echo "7️⃣ Bestandsintegriteit:"
if file "$BACKUP_FILE" | grep -qi "text\|ASCII\|UTF"; then
    echo "   ✅ Bestand is een tekstbestand (zoals verwacht voor SQL)"
else
    echo "   ⚠️  WAARSCHUWING: Bestand lijkt geen tekstbestand te zijn"
fi

# Check of bestand eindigt correct (niet abrupt afgebroken)
LAST_LINE=$(tail -1 "$BACKUP_FILE" 2>/dev/null)
if echo "$LAST_LINE" | grep -qE "\\\\\.|COMMIT|--.*end|--.*complete" 2>/dev/null; then
    echo "   ✅ Backup lijkt correct afgesloten te zijn"
else
    echo "   ⚠️  WAARSCHUWING: Backup eindigt mogelijk abrupt"
fi
echo ""

# Samenvatting
echo "=== Samenvatting ==="
echo ""
if [ "$FILE_SIZE_BYTES" -gt 10000 ] && [ "$FOUND_TABLES" -gt 0 ] && [ -s "$BACKUP_FILE" ]; then
    echo "✅ Backup lijkt GOED en VOLLEDIG te zijn"
    echo ""
    echo "Volgende stappen:"
    echo "1. Bewaar dit backup bestand op een veilige locatie"
    echo "2. Optioneel: Test de backup door deze te restoren op een test database"
    exit 0
else
    echo "⚠️  Backup heeft mogelijk problemen. Controleer de waarschuwingen hierboven."
    echo ""
    echo "Aanbevolen acties:"
    echo "1. Maak opnieuw een backup via: supabase db dump -f backup.sql"
    echo "2. Controleer of je project correct gelinkt is: supabase link --project-ref YOUR_REF"
    exit 1
fi

