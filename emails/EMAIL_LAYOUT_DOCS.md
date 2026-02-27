# EmailLayout Component

**Bestand:** `emails/EmailLayout.tsx`

## Overzicht

Dit is de "Master Template" voor alle uitgaande e-mails. Het component gebruikt `@react-email/components` en ondersteunt dynamische branding uit de database.

---

## Structuur (5 blokken)

```
┌─────────────────────────────────────────────────────────────────┐
│  1. TOP BAR (Wit)                                               │
│  ┌─────────┐  ┌────────────────────────────────────────┐       │
│  │  LOGO   │  │  Bedrijfsnaam                          │       │
│  └─────────┘  └────────────────────────────────────────┘       │
├─────────────────────────────────────────────────────────────────┤
│  2. COLORED HEADER (branding_header_background_color)           │
│                                                                 │
│               "Bevestiging" / "Factuur" / etc.                  │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  3. BODY (Wit)                                                  │
│                                                                 │
│               {children} - variabele content                    │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  4. CTA SECTION (Wit) - optioneel                               │
│                                                                 │
│              [ Button - branding_button_color ]                 │
│                                                                 │
├─────────────────────────────────────────────────────────────────┤
│  5. COLORED FOOTER (branding_header_background_color)           │
│                                                                 │
│         "Hulp nodig? We staan altijd voor u klaar!"             │
│              email@organisatie.nl                               │
│                 Tel: 06-12345678                                │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Props Interface

```typescript
interface EmailLayoutProps {
  previewText: string; // Email preview tekst (zichtbaar in inbox)
  headerTitle: string; // Titel in de gekleurde header
  children: React.ReactNode; // Body content
  cta?: {
    // Optionele CTA knop
    text: string;
    link: string;
  };
  branding: {
    logoUrl: string; // Logo URL
    headerBackgroundColor: string; // Header/footer kleur
    buttonColor: string; // CTA knop kleur
    companyName: string; // Bedrijfsnaam
    companyEmail: string; // Contact email
    companyPhone: string; // Contact telefoon
  };
}
```

---

## Voorbeeld Gebruik

### Basis voorbeeld

```tsx
import EmailLayout from './EmailLayout';
import { Text } from '@react-email/components';

const MyEmail = ({ customerName, branding }) => {
  return (
    <EmailLayout
      previewText="Uw boeking is bevestigd"
      headerTitle="Bevestiging"
      branding={branding}
      cta={{
        text: 'Bekijk mijn boeking',
        link: 'https://app.example.com/booking/123',
      }}
    >
      <Text style={{ color: '#333', fontSize: '16px' }}>Beste {customerName},</Text>
      <Text style={{ color: '#333', fontSize: '16px' }}>Uw boeking is succesvol bevestigd!</Text>
    </EmailLayout>
  );
};
```

### Zonder CTA knop

```tsx
<EmailLayout previewText="Uw factuur" headerTitle="Factuur" branding={branding}>
  {/* Content zonder knop */}
</EmailLayout>
```

### Branding object samenstellen

```typescript
// Vanuit database (organization_booking_settings + organisaties)
const branding = {
  logoUrl: settings.branding_logo_url || '',
  headerBackgroundColor: settings.branding_header_background_color || '#D4A574',
  buttonColor: settings.branding_button_color || '#2563EB',
  companyName: organisatie.bedrijfsnaam,
  companyEmail: organisatie.email,
  companyPhone: organisatie.telefoon || '',
};
```

---

## Features

| Feature                | Beschrijving                                                                     |
| ---------------------- | -------------------------------------------------------------------------------- |
| **Dynamische kleuren** | Header, footer en knop kleuren komen uit de database                             |
| **Auto contrast**      | Tekst kleur past zich automatisch aan (wit/donker) op basis van achtergrondkleur |
| **Fallback kleuren**   | Als database-kleur leeg is, worden fallbacks gebruikt                            |
| **Logo fallback**      | Als geen logo URL, toont eerste letter van bedrijfsnaam                          |
| **Max 600px breed**    | Standaard email breedte voor optimale weergave                                   |
| **Email-safe styling** | Inline styles voor maximale compatibiliteit                                      |

---

## Fallback Kleuren

Als de branding kleuren niet zijn ingesteld in de database, worden deze fallbacks gebruikt:

| Eigenschap              | Fallback kleur              |
| ----------------------- | --------------------------- |
| `headerBackgroundColor` | `#D4A574` (Warm beige/goud) |
| `buttonColor`           | `#2563EB` (Blauw)           |

---

## Contrast Berekening

Het component berekent automatisch of de tekst wit of donker moet zijn op basis van de achtergrondkleur:

```typescript
// Luminantie berekening
const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

// > 0.5 = lichte achtergrond → donkere tekst (#1F2937)
// ≤ 0.5 = donkere achtergrond → witte tekst (#FFFFFF)
```

---

## Gerelateerde Database Kolommen

De branding instellingen komen uit de `organization_booking_settings` tabel:

| Kolom                              | Gebruikt voor               |
| ---------------------------------- | --------------------------- |
| `branding_logo_url`                | Logo in top bar             |
| `branding_header_background_color` | Header & footer achtergrond |
| `branding_button_color`            | CTA knop kleur              |

Organisatie informatie komt uit de `organisaties` tabel:

| Kolom          | Gebruikt voor               |
| -------------- | --------------------------- |
| `bedrijfsnaam` | Naam naast logo & in footer |
| `email`        | Contact email in footer     |
| `telefoon`     | Contact telefoon in footer  |
