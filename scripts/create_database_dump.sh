#!/bin/bash

# Volledige database dump met pg_dump
# Vervang de connection string met je eigen Supabase connection string

# Haal de connection string uit je .env bestand of Supabase Dashboard
# Format: postgresql://postgres:[PASSWORD]@[HOST]:[PORT]/postgres

CONNECTION_STRING="${SUPABASE_DB_URL:-postgresql://postgres:YOUR_PASSWORD@db.YOUR_PROJECT_REF.supabase.co:5432/postgres}"

# Volledige dump (schema + data + policies + functions + triggers, etc.)
pg_dump "$CONNECTION_STRING" \
  --verbose \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --format=plain \
  --file=database_dump_$(date +%Y%m%d_%H%M%S).sql

echo "✅ Database dump gemaakt!"
