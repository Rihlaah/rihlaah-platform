# Analyse: Pilgrim Documents Upload & Opslag voor "Save Draft" Flow

## 1. Database Schema Analyse

### Tabel: `pilgrim_documents`

```sql
CREATE TABLE public.pilgrim_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pilgrim_id UUID REFERENCES public.pilgrims(id) ON DELETE CASCADE NOT NULL,  -- VERPLICHT
    document_name TEXT NOT NULL,
    document_url TEXT NOT NULL,
    document_type TEXT,
    upload_date TIMESTAMPTZ DEFAULT now() NOT NULL
);
```

**Belangrijke Constraint:**

- `pilgrim_id` is **VERPLICHT** (NOT NULL) en heeft een Foreign Key naar `public.pilgrims(id)`
- `ON DELETE CASCADE` betekent dat documenten worden verwijderd als de pelgrim wordt verwijderd

**RLS Policy:**

- RLS is enabled
- Policy: "Allow authenticated users to manage pilgrim documents"
- Dit betekent dat alleen **authenticated** users (ingelogde gebruikers) toegang hebben

## 2. Storage Bucket Analyse

### Bucket: `pilgrim-documents`

- **Type:** Public bucket
- **File size limit:** 10MB
- **Allowed MIME types:** PDF, images (JPEG, PNG, WebP), Word, Excel
- **Upload path pattern:** `pilgrim-documents/{pilgrimId}_{timestamp}_{documentName}.{ext}`

**Upload Methode:**

- Bestaande upload API (`app/api/upload/pilgrim-document/route.ts`) gebruikt **service role** (`supabaseAdmin`)
- Upload vereist momenteel een `pilgrimId` parameter
- Bestand wordt direct geüpload naar storage
- Daarna wordt een record aangemaakt in `pilgrim_documents` met de `pilgrim_id`

## 3. Huidige Implementatie Analyse

### Frontend (`CompleteProfileForm.tsx`)

- `passportFile` wordt opgeslagen als `File | null` in component state
- **Geen upload logica** bij "Tijdelijk opslaan"
- Bestand wordt alleen in browser memory gehouden tot final submit

### Backend (`process-completion/route.ts`)

- **Geen document upload logica** in de huidige implementatie
- Paspoort bestanden worden momenteel **niet** geüpload bij final submit

## 4. Probleemstelling

**Kernprobleem:**

- In de "Draft" fase bestaat `pilgrim_id` nog **niet** (alleen `booking_pilgrim_id`)
- `pilgrim_documents` vereist een **verplichte** `pilgrim_id` FK
- We kunnen dus **geen** record aanmaken in `pilgrim_documents` tijdens draft save

**Bijkomende uitdagingen:**

- RLS policy vereist "authenticated" users, maar draft flow gebruikt alleen een token (niet ingelogd)
- Storage upload kan wel via service role, maar database insert faalt zonder `pilgrim_id`

## 5. Oplossingsstrategieën

### Scenario A: Tijdelijke Opslag (AANBEVOLEN)

**Optie A1: Upload naar Storage met `booking_pilgrim_id` in path**

- **Voordelen:**
  - Bestanden zijn direct beschikbaar
  - Geen extra database kolommen nodig
  - Eenvoudige migratie naar `pilgrim_documents` bij final submit
- **Implementatie:**
  1. Upload bestand naar: `pilgrim-documents/drafts/{booking_pilgrim_id}_{timestamp}_{filename}.{ext}`
  2. Sla URL tijdelijk op in `booking_pilgrims` (nieuwe kolom: `paspoort_document_url`)
  3. Bij final submit: Verplaats bestand naar definitieve locatie en maak `pilgrim_documents` record

**Optie A2: Nieuwe tabel `booking_pilgrim_documents`**

- **Voordelen:**
  - Duidelijke scheiding tussen draft en final documents
  - Kan meerdere document types ondersteunen
- **Nadelen:**
  - Extra tabel en migratie nodig
  - Meer complexiteit

**Optie A3: JSONB kolom in `booking_pilgrims`**

- **Voordelen:**
  - Geen extra tabel
  - Flexibel voor meerdere documenten
- **Nadelen:**
  - Minder querybaar
  - Moeilijker te migreren

### Scenario B: Placeholder Pilgrim (NIET AANBEVOLEN)

- Maak alvast een "draft" pilgrim record aan
- **Nadelen:**
  - Vervuilt de `pilgrims` tabel met incomplete records
  - Complexe cleanup logica nodig
  - Kan conflicten veroorzaken bij final submit

## 6. Aanbevolen Oplossing: Optie A1

### Implementatie Plan:

#### Stap 1: Database Migratie

```sql
-- Voeg kolom toe aan booking_pilgrims voor tijdelijke document URL
ALTER TABLE public.booking_pilgrims
ADD COLUMN IF NOT EXISTS paspoort_document_url TEXT;
```

#### Stap 2: Upload API Aanpassen

- Maak nieuwe endpoint: `/api/booking/upload-draft-document`
- Accepteert: `token`, `booking_pilgrim_id`, `file`
- Upload naar: `pilgrim-documents/drafts/{booking_pilgrim_id}_{timestamp}_{filename}.{ext}`
- Update `booking_pilgrims.paspoort_document_url` met de URL
- **Geen** record in `pilgrim_documents` (nog niet mogelijk)

#### Stap 3: Draft Save Flow

- Bij "Tijdelijk opslaan": Upload documenten direct naar storage
- Sla URL op in `booking_pilgrims.paspoort_document_url`
- Bij herladen pagina: Toon documenten uit `booking_pilgrims.paspoort_document_url`

#### Stap 4: Final Submit Flow

- Na succesvolle `rpc_complete_booking_with_pilgrims`:
  1. Haal alle `booking_pilgrims` op met `paspoort_document_url`
  2. Voor elke pelgrim:
     - Verplaats bestand van `drafts/` naar definitieve locatie: `pilgrim-documents/{pilgrim_id}_{timestamp}_{filename}.{ext}`
     - Maak record in `pilgrim_documents` met `pilgrim_id`
     - Verwijder oude draft bestand
  3. Update `booking_pilgrims.paspoort_document_url` naar NULL (cleanup)

### Voordelen van deze aanpak:

✅ Bestanden zijn direct beschikbaar na upload  
✅ Geen incomplete records in `pilgrims` tabel  
✅ Eenvoudige migratie naar definitieve locatie  
✅ Geen RLS problemen (service role gebruikt)  
✅ Cleanup is eenvoudig (verwijder `drafts/` bestanden ouder dan X dagen)

## 7. Vervolg-Prompt voor Implementatie

### **Implementeer Document Upload voor "Save Draft" Flow**

**Context:**
Op basis van de analyse hebben we gekozen voor **Optie A1**: Upload documenten direct naar storage met `booking_pilgrim_id` in path, en migreer naar definitieve locatie bij final submit.

**Taken:**

1. **Database Migratie:**
   - Voeg kolom `paspoort_document_url TEXT` toe aan `booking_pilgrims` tabel
   - Maak migratie bestand: `migrations/20250225_add_paspoort_document_url_to_booking_pilgrims.sql`

2. **Nieuwe Upload API Route:**
   - Maak `app/api/booking/upload-draft-document/route.ts`
   - Accepteert: `token`, `booking_pilgrim_id`, `file` (FormData)
   - Valideer token (zonder te verbranden)
   - Upload naar: `pilgrim-documents/drafts/{booking_pilgrim_id}_{timestamp}_{filename}.{ext}`
   - Update `booking_pilgrims.paspoort_document_url` met de public URL
   - Return: `{ success: true, url: string, fileName: string }`

3. **Update Draft Save RPC:**
   - Update `rpc_save_booking_draft` om `paspoort_document_url` te kunnen updaten
   - Voeg parameter toe voor document URL (optioneel)

4. **Frontend: Upload Functionaliteit:**
   - In `CompleteProfileForm.tsx`:
     - Maak functie `handlePassportUpload(bookingPilgrimId, file)`
     - Upload direct bij file select (of bij "Tijdelijk opslaan")
     - Toon loading state tijdens upload
     - Sla URL op in form state: `passportDocumentUrl: string | null`
     - Toon preview/indicator als document is geüpload

5. **Frontend: Document Weergave:**
   - Bij herladen pagina: Check `booking_pilgrim.paspoort_document_url`
   - Toon "Document geüpload" indicator als URL bestaat
   - Optioneel: Toon preview of download link

6. **Final Submit: Document Migratie:**
   - In `app/api/booking/process-completion/route.ts`:
     - Na succesvolle `rpc_complete_booking_with_pilgrims`:
     - Haal alle `booking_pilgrims` op met `paspoort_document_url`
     - Voor elke pelgrim met document:
       - Verplaats bestand van `drafts/` naar `pilgrim-documents/{pilgrim_id}_{timestamp}_{filename}.{ext}`
       - Maak record in `pilgrim_documents` met `pilgrim_id`
       - Verwijder oude draft bestand
       - Update `booking_pilgrims.paspoort_document_url` naar NULL

**Technische Details:**

- Gebruik `supabaseAdmin` (service role) voor alle storage operaties
- Bestandsvalidatie: Max 10MB, alleen PDF en images
- Error handling: Cleanup uploaded files bij errors
- Storage path: `pilgrim-documents/drafts/` voor draft, `pilgrim-documents/` voor final

**Output:**
Genereer de code voor alle bovenstaande componenten en migraties.
