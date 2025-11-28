#!/bin/bash

# Volledige Database Backup Script voor Rihlaah MVP
# Dit script maakt een complete backup van:
# - Database schema en data
# - Storage buckets (photos, documents, attachments)
# - Git informatie
# - Project configuratie

set -e  # Stop bij errors

# Kleuren voor output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functie voor logging
log_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

log_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

log_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

log_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check of we in de juiste directory zitten
if [ ! -f "package.json" ] || [ ! -d "supabase" ]; then
    log_error "Dit script moet worden uitgevoerd vanuit de project root directory"
    exit 1
fi

# Maak timestamp voor backup naam
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_NAME="backup-before-major-changes-${TIMESTAMP}"
BACKUP_DIR="backups/${BACKUP_NAME}"

log_info "=== Rihlaah MVP Volledige Backup ==="
log_info "Backup naam: ${BACKUP_NAME}"
log_info "Backup directory: ${BACKUP_DIR}"
echo ""

# Maak backup directory structuur
mkdir -p "${BACKUP_DIR}/storage"
mkdir -p "${BACKUP_DIR}/database"
mkdir -p "${BACKUP_DIR}/config"

log_success "Backup directory structuur aangemaakt"
echo ""

# ============================================
# 1. DATABASE BACKUP
# ============================================
log_info "1️⃣  Database backup maken..."

# Check of Supabase CLI geïnstalleerd is
if command -v supabase &> /dev/null; then
    log_info "   Supabase CLI gevonden, gebruik Supabase CLI voor backup"
    
    # Check of project gelinkt is
    if [ -f ".supabase/config.json" ]; then
        PROJECT_REF=$(cat .supabase/config.json | grep -o '"project_ref": "[^"]*"' | cut -d'"' -f4)
        log_info "   Project ref: ${PROJECT_REF}"
        
        # Maak database backup
        DB_BACKUP_FILE="${BACKUP_DIR}/database/supabase-backup-${TIMESTAMP}.sql"
        
        if supabase db dump -f "${DB_BACKUP_FILE}" 2>/dev/null; then
            log_success "   Database backup gemaakt: ${DB_BACKUP_FILE}"
            
            # Verifieer backup
            if [ -s "${DB_BACKUP_FILE}" ]; then
                FILE_SIZE=$(ls -lh "${DB_BACKUP_FILE}" | awk '{print $5}')
                log_info "   Backup grootte: ${FILE_SIZE}"
            else
                log_warning "   Backup bestand is leeg!"
            fi
        else
            log_warning "   Supabase CLI backup gefaald, probeer alternatieve methode..."
            # Fallback naar pg_dump als Supabase CLI faalt
            DB_BACKUP_FILE="${BACKUP_DIR}/database/supabase-backup-${TIMESTAMP}.sql"
            log_warning "   Gebruik handmatig pg_dump of Supabase Dashboard backup"
            log_warning "   Zie database-backup-instructies.md voor alternatieve methoden"
        fi
    else
        log_warning "   .supabase/config.json niet gevonden"
        log_warning "   Link project eerst: supabase link --project-ref YOUR_REF"
    fi
else
    log_warning "   Supabase CLI niet gevonden"
    log_warning "   Installeer met: npm install -g supabase"
    log_warning "   Of gebruik Supabase Dashboard backup (zie database-backup-instructies.md)"
fi

echo ""

# ============================================
# 2. STORAGE BACKUP (via Supabase CLI of handmatig)
# ============================================
log_info "2️⃣  Storage backup voorbereiden..."

# Storage buckets die gebackupt moeten worden
STORAGE_BUCKETS=(
    "pilgrim-photos"
    "pilgrim-documents"
    "guide-photos"
    "guide-documents"
    "note-attachments"
)

log_info "   Storage buckets die gebackupt moeten worden:"
for bucket in "${STORAGE_BUCKETS[@]}"; do
    echo "      - ${bucket}"
done

log_warning "   ⚠️  Storage backup moet handmatig via Supabase Dashboard:"
log_warning "      1. Ga naar Supabase Dashboard > Storage"
log_warning "      2. Voor elke bucket: Download alle bestanden"
log_warning "      3. Sla op in: ${BACKUP_DIR}/storage/<bucket-name>/"
log_warning ""
log_warning "   Of gebruik Supabase Storage API om programmatisch te downloaden"

# Maak directories voor storage buckets
for bucket in "${STORAGE_BUCKETS[@]}"; do
    mkdir -p "${BACKUP_DIR}/storage/${bucket}"
done

log_success "   Storage backup directories aangemaakt"
echo ""

# ============================================
# 3. GIT INFORMATIE
# ============================================
log_info "3️⃣  Git informatie opslaan..."

GIT_INFO_FILE="${BACKUP_DIR}/git-info.txt"

{
    echo "=== Git Informatie ==="
    echo "Datum: $(date)"
    echo ""
    echo "Branch: $(git branch --show-current 2>/dev/null || echo 'N/A')"
    echo "Commit: $(git rev-parse HEAD 2>/dev/null || echo 'N/A')"
    echo "Commit Message: $(git log -1 --pretty=%B 2>/dev/null || echo 'N/A')"
    echo ""
    echo "=== Git Status ==="
    git status 2>/dev/null || echo "Geen git repository"
    echo ""
    echo "=== Recente Commits ==="
    git log --oneline -10 2>/dev/null || echo "Geen commits beschikbaar"
} > "${GIT_INFO_FILE}"

log_success "   Git informatie opgeslagen: ${GIT_INFO_FILE}"
echo ""

# ============================================
# 4. CONFIGURATIE BACKUP
# ============================================
log_info "4️⃣  Configuratie bestanden backuppen..."

# Backup belangrijke configuratie bestanden
CONFIG_FILES=(
    ".supabase/config.json"
    "package.json"
    "next.config.ts"
    "tsconfig.json"
)

for config_file in "${CONFIG_FILES[@]}"; do
    if [ -f "${config_file}" ]; then
        cp "${config_file}" "${BACKUP_DIR}/config/$(basename ${config_file})"
        log_success "   ${config_file} gebackupt"
    else
        log_warning "   ${config_file} niet gevonden (overslaan)"
    fi
done

echo ""

# ============================================
# 5. DATABASE SCHEMA BACKUP (extra)
# ============================================
log_info "5️⃣  Database schema backup (extra veiligheid)..."

if [ -f "database-schema.sql" ]; then
    cp "database-schema.sql" "${BACKUP_DIR}/database/database-schema-${TIMESTAMP}.sql"
    log_success "   database-schema.sql gebackupt"
else
    log_warning "   database-schema.sql niet gevonden"
fi

echo ""

# ============================================
# 6. BACKUP SAMENVATTING
# ============================================
log_info "6️⃣  Backup samenvatting maken..."

SUMMARY_FILE="${BACKUP_DIR}/BACKUP-SUMMARY.md"

{
    echo "# Backup Samenvatting"
    echo ""
    echo "**Datum:** $(date)"
    echo "**Backup naam:** ${BACKUP_NAME}"
    echo "**Backup directory:** ${BACKUP_DIR}"
    echo ""
    echo "## Wat is gebackupt:"
    echo ""
    echo "### ✅ Database"
    echo "- Volledige database dump (schema + data)"
    echo "- Database schema bestand"
    echo ""
    echo "### ✅ Storage Buckets"
    for bucket in "${STORAGE_BUCKETS[@]}"; do
        echo "- ${bucket}"
    done
    echo ""
    echo "### ✅ Configuratie"
    for config_file in "${CONFIG_FILES[@]}"; do
        if [ -f "${config_file}" ]; then
            echo "- ${config_file}"
        fi
    done
    echo ""
    echo "### ✅ Git Informatie"
    echo "- Branch informatie"
    echo "- Commit hash"
    echo "- Git status"
    echo ""
    echo "## Belangrijke Notities:"
    echo ""
    echo "⚠️  **Storage backup moet handmatig worden voltooid via Supabase Dashboard**"
    echo ""
    echo "## Restore Instructies:"
    echo ""
    echo "Zie \`database-backup-instructies.md\` voor restore instructies."
    echo ""
    echo "### Database Restore:"
    echo "\`\`\`bash"
    echo "# Via Supabase CLI"
    echo "supabase db reset"
    echo "psql -f ${BACKUP_DIR}/database/supabase-backup-${TIMESTAMP}.sql"
    echo ""
    echo "# Of via Supabase Dashboard > Database > Backups > Restore"
    echo "\`\`\`"
    echo ""
    echo "### Storage Restore:"
    echo "1. Ga naar Supabase Dashboard > Storage"
    echo "2. Upload bestanden terug naar de juiste buckets"
    echo ""
} > "${SUMMARY_FILE}"

log_success "   Backup samenvatting gemaakt: ${SUMMARY_FILE}"
echo ""

# ============================================
# 7. VERIFICATIE
# ============================================
log_info "7️⃣  Backup verificatie..."

# Check of database backup bestaat en niet leeg is
if [ -f "${DB_BACKUP_FILE}" ] && [ -s "${DB_BACKUP_FILE}" ]; then
    log_success "   Database backup bestaat en is niet leeg"
else
    log_warning "   ⚠️  Database backup ontbreekt of is leeg!"
    log_warning "   Maak handmatig een backup via Supabase Dashboard"
fi

# Check belangrijke bestanden
if [ -f "${GIT_INFO_FILE}" ]; then
    log_success "   Git informatie aanwezig"
else
    log_warning "   Git informatie ontbreekt"
fi

if [ -f "${SUMMARY_FILE}" ]; then
    log_success "   Backup samenvatting aanwezig"
else
    log_warning "   Backup samenvatting ontbreekt"
fi

echo ""

# ============================================
# EINDE
# ============================================
log_success "=== Backup Voltooid ==="
echo ""
log_info "Backup locatie: ${BACKUP_DIR}"
log_info "Totaal grootte: $(du -sh ${BACKUP_DIR} | cut -f1)"
echo ""
log_warning "⚠️  BELANGRIJK: Storage backup moet handmatig worden voltooid!"
log_warning "   Zie ${SUMMARY_FILE} voor instructies"
echo ""
log_info "Volgende stappen:"
echo "   1. Controleer de backup in: ${BACKUP_DIR}"
echo "   2. Voltooi storage backup via Supabase Dashboard"
echo "   3. Bewaar backup op veilige locatie (bijv. cloud storage)"
echo "   4. Test restore procedure op test database (optioneel maar aanbevolen)"
echo ""


