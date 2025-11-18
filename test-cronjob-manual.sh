#!/bin/bash

# ============================================
# Test Script: Cronjob API Route
# ============================================
# Dit script test de cronjob API route handmatig

# Vervang deze waarden:
API_URL="${API_URL:-http://localhost:3000}"
CRON_SECRET="${CRON_SECRET:-your-cron-secret-here}"

echo "Testing cronjob API route..."
echo "API URL: $API_URL"
echo ""

# Test de API route
response=$(curl -s -w "\nHTTP_STATUS:%{http_code}" \
  -X GET \
  -H "Authorization: Bearer $CRON_SECRET" \
  "$API_URL/api/cron/update-pilgrim-status")

# Split response en status code
http_body=$(echo "$response" | sed -E 's/HTTP_STATUS\:[0-9]{3}$//')
http_status=$(echo "$response" | tr -d '\n' | sed -E 's/.*HTTP_STATUS:([0-9]{3})$/\1/')

echo "HTTP Status: $http_status"
echo ""
echo "Response:"
echo "$http_body" | jq '.' 2>/dev/null || echo "$http_body"

if [ "$http_status" = "200" ]; then
  echo ""
  echo "✅ Cronjob test successful!"
else
  echo ""
  echo "❌ Cronjob test failed with status $http_status"
  exit 1
fi

