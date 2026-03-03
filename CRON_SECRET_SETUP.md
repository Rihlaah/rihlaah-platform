# CRON_SECRET Environment Variable Setup

## 📋 Overzicht

De `CRON_SECRET` environment variable wordt gebruikt om de cronjob API route te beveiligen. Zonder deze variable is de endpoint publiek toegankelijk (wat een security risico is).

---

## 🏠 Lokaal Development (`.env.local`)

**Locatie**: Maak een bestand `.env.local` in de root directory van je project.

**Stappen**:

1. Maak een nieuw bestand `.env.local` in de root directory (naast `package.json`)
2. Voeg de volgende regel toe:
   ```bash
   CRON_SECRET=your-secret-key-here
   ```
3. Vervang `your-secret-key-here` met een willekeurige, veilige string (bijv. een UUID of een lange random string)

**Voorbeeld**:

```bash
# .env.local
CRON_SECRET=a1b2c3d4-e5f6-7890-abcd-ef1234567890
```

**⚠️ Belangrijk**:

- `.env.local` staat al in `.gitignore`, dus wordt niet gecommit naar git
- Gebruik een sterke, unieke waarde
- Deel deze waarde niet publiekelijk

**Test lokaal**:

```bash
# Test de API route lokaal
curl -H "Authorization: Bearer your-secret-key-here" http://localhost:3000/api/cron/update-pilgrim-status
```

---

## ☁️ Vercel (Production)

**Locatie**: Vercel Dashboard → Project Settings → Environment Variables

**Stappen**:

1. Ga naar je Vercel Dashboard: https://vercel.com/dashboard
2. Selecteer je project
3. Ga naar **Settings** → **Environment Variables**
4. Klik op **Add New**
5. Voeg toe:
   - **Name**: `CRON_SECRET`
   - **Value**: Je secret key (bijv. een UUID)
   - **Environment**: Selecteer alle environments (Production, Preview, Development)
6. Klik op **Save**

**⚠️ Belangrijk**:

- Gebruik dezelfde waarde voor alle environments, of verschillende waarden per environment
- Na het toevoegen moet je mogelijk een nieuwe deployment triggeren

**Test in production**:

```bash
# Test de API route in production
curl -H "Authorization: Bearer your-secret-key-here" https://your-domain.vercel.app/api/cron/update-pilgrim-status
```

---

## 🔐 Secret Key Genereren

Je kunt een veilige secret key genereren op verschillende manieren:

**Optie 1: Via Terminal (macOS/Linux)**:

```bash
# Genereer een UUID
uuidgen

# Of genereer een random string
openssl rand -hex 32
```

**Optie 2: Via Online Tool**:

- https://www.uuidgenerator.net/
- https://randomkeygen.com/

**Optie 3: Via Node.js**:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**Aanbevolen lengte**: Minimaal 32 karakters voor goede beveiliging.

---

## ✅ Verificatie

Na het toevoegen van de environment variable:

1. **Restart je development server** (als lokaal):

   ```bash
   # Stop de server (Ctrl+C) en start opnieuw
   pnpm dev
   ```

2. **Test de API route**:

   ```bash
   # Zonder secret (moet 401 Unauthorized geven als CRON_SECRET is geconfigureerd)
   curl http://localhost:3000/api/cron/update-pilgrim-status

   # Met secret (moet 200 OK geven)
   curl -H "Authorization: Bearer your-secret-key-here" http://localhost:3000/api/cron/update-pilgrim-status
   ```

3. **Check de logs**:
   - Als `CRON_SECRET` niet is geconfigureerd, zie je een waarschuwing in de logs
   - Als `CRON_SECRET` wel is geconfigureerd maar de header ontbreekt, krijg je 401 Unauthorized

---

## 🔄 Update Cronjob Configuratie

Na het toevoegen van `CRON_SECRET`, moet je de cronjob configuratie updaten:

**In `fase-5-configureer-cronjob.sql`**:

- Vervang `<CRON_SECRET>` met de waarde die je hebt ingesteld
- Vervang `<API_URL>` met je production URL (bijv. `https://your-app.vercel.app`)

---

## 📝 Best Practices

1. **Gebruik verschillende secrets voor development en production**
2. **Roteer secrets regelmatig** (bijv. elk kwartaal)
3. **Deel secrets nooit publiekelijk** (niet in git, niet in screenshots, etc.)
4. **Gebruik een password manager** om secrets veilig op te slaan
5. **Monitor access logs** om te zien of de endpoint wordt misbruikt

---

## 🆘 Troubleshooting

**Probleem**: API route geeft 401 Unauthorized

- **Oplossing**: Check of de `Authorization: Bearer <CRON_SECRET>` header correct is
- **Oplossing**: Check of `CRON_SECRET` environment variable is ingesteld
- **Oplossing**: Restart de server na het toevoegen van de variable

**Probleem**: API route is publiek toegankelijk (geen beveiliging)

- **Oplossing**: Voeg `CRON_SECRET` toe aan environment variables
- **Oplossing**: Check of de variable correct is geladen (restart server)

**Probleem**: Environment variable wordt niet geladen

- **Oplossing**: Check of het bestand `.env.local` in de root directory staat
- **Oplossing**: Check of de variable naam exact `CRON_SECRET` is (hoofdletters)
- **Oplossing**: Restart de server na het toevoegen
