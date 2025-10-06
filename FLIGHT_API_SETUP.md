# Flight API Setup

## AviationStack API Integration

Deze applicatie gebruikt de AviationStack API voor real-time vluchtgegevens.

### Setup ✅ VOLTOOID

1. **Registreer bij AviationStack:**
   - Ga naar: https://aviationstack.com/
   - Maak een gratis account aan
   - Krijg 1000 gratis requests per maand

2. **API Key toegevoegd:**
   ```bash
   # .env.local
   AVIATION_STACK_API_KEY=3adc17e15bccbdb94d0ff897a3ee335b
   ```
   
3. **Status:** ✅ **ACTIEF** - API verbinding succesvol getest!

4. **API Endpoints:**
   - `GET /api/flights/[flightNumber]?direction=heen|terug`
   - Haalt real-time vluchtgegevens op

### Features

- ✅ **Real-time vluchtgegevens** van AviationStack
- ✅ **Automatische invulling** van airline, luchthavens, tijd
- ✅ **Richting-afhankelijke lookup** (heen/terug)
- ✅ **Fallback naar lokale database** als API faalt
- ✅ **CORS-vrije API routes** via Next.js
- ✅ **API Key geconfigureerd** en getest
- ✅ **100 requests per maand** in gratis tier

### Gebruik

1. **Trip Creation:** Vul vluchtnummer in → automatische invulling
2. **Trip Edit:** Vul vluchtnummer in → automatische invulling
3. **Real-time data:** Altijd actuele vluchtgegevens

### Kosten

- **Gratis tier:** 100 requests/maand
- **Paid plans:** Vanaf $9.99/maand voor meer requests

### Alternatieve APIs

Als AviationStack niet voldoet, kunnen we ook overwegen:
- **FlightAware API** - Meer real-time data
- **Amadeus API** - Professionele reis API
- **OpenFlights Database** - Open source alternatief
