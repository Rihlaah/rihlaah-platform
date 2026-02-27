# PDF Download Color Error - Analyse & Oplossingen

## Probleem

Bij het downloaden van een factuur als PDF via de "Download PDF" knop op `/dashboard/organisator/boekingen/[id]/invoice` krijgt de gebruiker de volgende error:

```
Error: Attempting to parse an unsupported color function "lab"
```

**Stack trace:**

- `at Object.parse (color.ts:15:23)`
- `at parse (index.ts:307:38)`
- `at new CSSParsedDeclaration (index.ts:161:31)`
- ... (html2canvas parsing chain)

**Oorzaak:**
De `branding_button_color` uit `organization_booking_settings` kan moderne CSS color functies bevatten (zoals `lab()`, `oklab()`, etc.) die niet worden ondersteund door `html2pdf.js` en `html2canvas`. Deze libraries kunnen alleen traditionele kleurformaten parsen (hex, rgb, rgba).

## Oplossingspogingen

### Poging 1: Kleur conversie functie toevoegen

- **Actie:** `convertColorToHex()` functie gemaakt die moderne color functies converteert naar hex
- **Methode:** Gebruikt `window.getComputedStyle()` om de kleur te berekenen en dan naar hex te converteren
- **Resultaat:** ❌ Niet voldoende - html2canvas probeert de kleur te parsen voordat de conversie plaatsvindt

### Poging 2: Element clonen en styles converteren

- **Actie:** Element clonen en alle inline styles converteren voordat html2canvas ze ziet
- **Methode:**
  - Clone het `invoice-paper` element
  - Loop door alle elementen en converteer `color`, `borderBottomColor`, `backgroundColor`
  - Voeg gekloonde element toe aan DOM voor rendering
- **Resultaat:** ❌ Nog steeds error - html2canvas parst CSS voordat de conversie plaatsvindt

### Poging 3: buttonColor al converteren bij data loading

- **Actie:** `buttonColor` al converteren naar hex wanneer `invoiceData` wordt geladen
- **Methode:**
  ```typescript
  const buttonColor = invoiceData
    ? convertColorToHex(invoiceData.branding.button_color)
    : '#b38944';
  ```
- **Resultaat:** ⚠️ Gedeeltelijk - inline styles gebruiken nu hex, maar error blijft bestaan

### Poging 4: html2canvas onclone callback

- **Actie:** `onclone` callback toegevoegd aan html2canvas configuratie
- **Methode:** Converteert alle kleuren in de gekloonde document voordat html2canvas ze verwerkt
- **Resultaat:** ⚠️ Nog niet volledig getest - mogelijk nog steeds problemen

### Poging 5: Style attribute parsing en replacement

- **Actie:** Regex-based style attribute parsing om alle color values te vinden en te converteren
- **Methode:**
  - Zoek alle style attributes
  - Vervang `buttonColor` met hex versie
  - Parse color properties en converteer naar hex
- **Resultaat:** ⚠️ Complex - mogelijk nog steeds niet volledig effectief

## Huidige Code Implementatie

### Locatie

`app/dashboard/organisator/boekingen/[id]/invoice/page.tsx`

### Belangrijke Code Secties

#### 1. Color Conversion Functie

```typescript
const convertColorToHex = (color: string | null): string => {
  if (!color) return '#b38944';

  // If already hex, return as is
  if (color.startsWith('#')) {
    return color;
  }

  // If it's a modern color function (lab, oklab, etc.), convert to hex
  try {
    // Create a temporary element to compute the color
    const tempDiv = document.createElement('div');
    tempDiv.style.position = 'absolute';
    tempDiv.style.visibility = 'hidden';
    tempDiv.style.color = color;
    document.body.appendChild(tempDiv);

    // Force a reflow to ensure the style is applied
    void tempDiv.offsetHeight;

    const computedColor = window.getComputedStyle(tempDiv).color;
    document.body.removeChild(tempDiv);

    // Convert rgb/rgba to hex
    const rgbMatch = computedColor.match(/\d+/g);
    if (rgbMatch && rgbMatch.length >= 3) {
      const r = parseInt(rgbMatch[0]).toString(16).padStart(2, '0');
      const g = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
      const b = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    }
  } catch (e) {
    console.warn('Error converting color:', e, 'Color value:', color);
  }

  // Fallback to default
  return '#b38944';
};
```

#### 2. buttonColor Conversie bij Data Loading

```typescript
// Convert buttonColor to hex when invoiceData is loaded
const buttonColor = invoiceData ? convertColorToHex(invoiceData.branding.button_color) : '#b38944';
```

#### 3. PDF Download Functie

```typescript
const handleDownloadPDF = async () => {
  try {
    const html2pdf = (await import('html2pdf.js')).default;
    const element = document.getElementById('invoice-paper');
    if (!element) {
      throw new Error('Invoice element not found');
    }

    // Clone the element to avoid modifying the original
    const clonedElement = element.cloneNode(true) as HTMLElement;

    // Convert all inline styles that contain color values to hex format
    const allElements = clonedElement.querySelectorAll('*');
    const buttonColorHex = convertColorToHex(buttonColor);

    allElements.forEach((el) => {
      const htmlEl = el as HTMLElement;
      const styleAttr = htmlEl.getAttribute('style');

      if (styleAttr) {
        // Replace any occurrence of buttonColor with hex version
        let newStyle = styleAttr;
        if (buttonColor && styleAttr.includes(buttonColor)) {
          newStyle = newStyle.replace(
            new RegExp(buttonColor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'),
            buttonColorHex,
          );
        }

        // Also convert any other color values in the style
        const colorMatches = newStyle.match(
          /(color|background-color|border-color|border-bottom-color):\s*([^;]+)/gi,
        );
        if (colorMatches) {
          colorMatches.forEach((match) => {
            const parts = match.split(':');
            if (parts.length === 2) {
              const prop = parts[0].trim();
              const value = parts[1].trim();
              const hexValue = convertColorToHex(value);
              newStyle = newStyle.replace(match, `${prop}: ${hexValue}`);
            }
          });
        }

        htmlEl.setAttribute('style', newStyle);
      }
    });

    // Temporarily append cloned element to body for rendering
    clonedElement.style.position = 'absolute';
    clonedElement.style.left = '-9999px';
    document.body.appendChild(clonedElement);

    const opt = {
      margin: 0,
      filename: `factuur-${invoiceData?.invoice.invoice_number || 'onbekend'}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc: Document) => {
          // Ensure all colors are in hex format in the cloned document
          const allElements = clonedDoc.querySelectorAll('*');
          allElements.forEach((el) => {
            const htmlEl = el as HTMLElement;
            if (htmlEl.style.color) {
              htmlEl.style.color = convertColorToHex(htmlEl.style.color);
            }
            if (htmlEl.style.borderBottomColor) {
              htmlEl.style.borderBottomColor = convertColorToHex(htmlEl.style.borderBottomColor);
            }
            if (htmlEl.style.backgroundColor) {
              htmlEl.style.backgroundColor = convertColorToHex(htmlEl.style.backgroundColor);
            }
          });
        },
      },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    };

    await html2pdf().set(opt).from(clonedElement).save();

    // Clean up
    document.body.removeChild(clonedElement);
  } catch (error) {
    console.error('Error generating PDF:', error);
    alert('Er is een fout opgetreden bij het genereren van de PDF');
  }
};
```

#### 4. Gebruik van buttonColor in Component

```typescript
// In de JSX worden inline styles gebruikt met buttonColor:
<h1 style={{ color: buttonColor }}>FACTUUR</h1>
<tr style={{ borderBottomColor: buttonColor }}>
<div style={{ color: buttonColor }}>اللَّهُمَّ تَقَبَّلْ...</div>
```

## Mogelijke Oplossingen (Nog Niet Geïmplementeerd)

### Optie 1: CSS Custom Properties (CSS Variables)

- Gebruik CSS variables in plaats van inline styles
- Converteer de waarde van de CSS variable naar hex voordat html2canvas het ziet
- **Voordeel:** Minder inline styles, makkelijker te converteren

### Optie 2: Server-side PDF Generatie

- Gebruik een server-side library zoals `puppeteer` of `playwright`
- Genereer PDF op de server waar we volledige controle hebben over CSS parsing
- **Voordeel:** Volledige controle, geen browser compatibiliteit issues

### Optie 3: Alternatieve PDF Library

- Vervang `html2pdf.js` met een andere library die moderne CSS color functies ondersteunt
- Bijvoorbeeld: `jsPDF` met `html2canvas` direct, of `pdfmake`
- **Voordeel:** Mogelijk betere ondersteuning voor moderne CSS

### Optie 4: Database Fix

- Zorg dat `branding_button_color` altijd hex formaat bevat in de database
- Valideer en converteer bij het opslaan van settings
- **Voordeel:** Preventief - voorkomt het probleem bij de bron

### Optie 5: CSS-in-JS met Styled Components

- Gebruik een CSS-in-JS library die automatisch kleuren converteert
- **Voordeel:** Automatische conversie, maar vereist refactoring

## Aanbevolen Volgende Stappen

1. **Debug logging toevoegen:**
   - Log de exacte `buttonColor` waarde die wordt gebruikt
   - Log welke kleuren worden geconverteerd
   - Log of de conversie succesvol is

2. **Test met verschillende color formats:**
   - Test met `lab()` color
   - Test met `oklab()` color
   - Test met `rgb()` color
   - Test met hex color

3. **Database validatie:**
   - Controleer welke color formaten er daadwerkelijk in de database staan
   - Overweeg een migratie om alle kleuren naar hex te converteren

4. **Alternatieve aanpak:**
   - Overweeg server-side PDF generatie als de client-side aanpak blijft falen
   - Of gebruik een andere PDF library die moderne CSS beter ondersteunt

## Conclusie

Het probleem is dat `html2canvas` (gebruikt door `html2pdf.js`) moderne CSS color functies zoals `lab()` niet kan parsen. Hoewel er meerdere pogingen zijn gedaan om kleuren te converteren voordat html2canvas ze ziet, blijft het probleem bestaan. Dit suggereert dat html2canvas mogelijk CSS parseert op een niveau dat niet toegankelijk is via onze conversie functies, of dat er andere bronnen van moderne color functies zijn die we nog niet hebben geïdentificeerd.

**Status:** ⚠️ **Nog niet volledig opgelost** - Vereist verdere debugging of alternatieve aanpak.
