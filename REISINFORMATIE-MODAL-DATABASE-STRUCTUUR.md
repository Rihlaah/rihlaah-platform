# Reisinformatie-modal Database Structuur

## Tabel: `organization_booking_settings`

Alle Reisinformatie-modal data wordt opgeslagen in de tabel `organization_booking_settings`.

### Kolommen:

1. **`branding_header_image_url`** (TEXT)
   - **Gebruik:** Omslagfoto URL
   - **Type:** TEXT (kan NULL zijn)
   - **Voorbeeld:** `https://[supabase-url]/storage/v1/object/public/organization-logos/header-images/[uuid]_header_[timestamp].jpg`

2. **`modal_config`** (JSONB)
   - **Gebruik:** Bevat alle modal configuratie data
   - **Type:** JSONB (kan NULL zijn)
   - **Structuur:**
     ```json
     {
       "promotion_label": "Dikste deal!",
       "text_field_1": "November (11 dagen)",
       "text_field_2": "5 sterren hotels",
       "text_field_3": "Directe terugvlucht",
       "text_field_4": "Hotels <300m naar al-haram",
       "text_field_5": "-"
     }
     ```

### Database Schema:

```sql
CREATE TABLE organization_booking_settings (
    id UUID PRIMARY KEY,
    organisatie_id UUID NOT NULL UNIQUE,
    branding_header_image_url TEXT,  -- Omslagfoto
    modal_config JSONB,              -- Promotielabel + Tekstvelden 1-5
    -- ... andere kolommen
);
```

### Query Voorbeelden:

**Alle modal data ophalen:**
```sql
SELECT 
    branding_header_image_url,
    modal_config
FROM organization_booking_settings
WHERE organisatie_id = '[organisatie-id]';
```

**Specifieke velden uit modal_config:**
```sql
SELECT 
    branding_header_image_url,
    modal_config->>'promotion_label' AS promotion_label,
    modal_config->>'text_field_1' AS text_field_1,
    modal_config->>'text_field_2' AS text_field_2,
    modal_config->>'text_field_3' AS text_field_3,
    modal_config->>'text_field_4' AS text_field_4,
    modal_config->>'text_field_5' AS text_field_5
FROM organization_booking_settings
WHERE organisatie_id = '[organisatie-id]';
```

### Trip-level Overrides:

Voor trip-specifieke overrides wordt de tabel `trip_booking_settings` gebruikt:

- **`modal_config_override`** (JSONB)
  - Bevat trip-specifieke overrides voor modal configuratie
  - Als deze bestaat, wordt deze gebruikt in plaats van `organization_booking_settings.modal_config`
  - Structuur is hetzelfde als `modal_config`

**Let op:** `branding_header_image_url` heeft GEEN trip-level override. Deze komt altijd van `organization_booking_settings`.

