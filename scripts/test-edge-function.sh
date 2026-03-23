#!/bin/bash
# Test script voor Edge Function
# Vervang YOUR_SERVICE_ROLE_KEY en YOUR_PROJECT_REF met je echte waarden

SERVICE_ROLE_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind0dWtqYnpna2ltcWZyb3RybmVnIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1OTI2NjQxNywiZXhwIjoyMDc0ODQyNDE3fQ.zz6k6Wd4ZODL3-yohT5-ZDgrCbmgplYm75akGMszdp4"
PROJECT_REF="wtukjbzgkimqfrotrneg"

echo "Testing Edge Function: update-pilgrim-status"
echo "=============================================="
echo ""

curl -X POST \
  -H "Authorization: Bearer ${SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  "https://${PROJECT_REF}.supabase.co/functions/v1/update-pilgrim-status"

echo ""
echo ""
echo "Done! Check the response above."

