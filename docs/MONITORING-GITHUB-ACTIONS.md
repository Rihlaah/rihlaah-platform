# Monitoring: GitHub Actions Cronjob

## 📊 Workflow Status Badge

De workflow status badge is toegevoegd aan de README.md. Deze toont de status van de laatste workflow run:

- ✅ **Green**: Laatste run was succesvol
- ❌ **Red**: Laatste run is gefaald
- ⚠️ **Yellow**: Workflow is bezig

**Badge URL**:

```
https://github.com/rihlaah/rihlaah-mvp/workflows/Update%20Pilgrim%20Status%20Daily%20Cronjob/badge.svg
```

---

## 📧 GitHub Actions Notifications

### Standaard Notificaties

GitHub stuurt automatisch emails bij:

- ✅ Workflow failures
- ✅ Workflow cancellations
- ✅ Workflow runs die langer dan 1 uur duren

### Notificaties Configureren

1. Ga naar GitHub → Settings → Notifications
2. Scroll naar "Actions"
3. Configureer welke notificaties je wilt ontvangen:
   - ✅ Workflow runs failures
   - ✅ Workflow runs cancellations
   - ✅ Workflow runs die langer dan 1 uur duren
   - ✅ Workflow runs die wachten op goedkeuring

### Email Notificaties

Standaard ontvang je emails bij failures. Je kunt dit aanpassen in:

- GitHub → Settings → Notifications → Email preferences
- Selecteer "Actions" sectie
- Kies welke events je per email wilt ontvangen

---

## 🔍 Workflow Monitoring

### Via GitHub UI

1. Ga naar: https://github.com/rihlaah/rihlaah-mvp/actions
2. Selecteer "Update Pilgrim Status Daily Cronjob"
3. Bekijk recente runs:
   - ✅ Groen = Succesvol
   - ❌ Rood = Gefaald
   - ⚠️ Geel = In uitvoering

### Workflow Logs Bekijken

1. Klik op een workflow run
2. Klik op de job "call-edge-function"
3. Bekijk de logs:
   - HTTP Status Code
   - Edge Function response
   - Statistieken (organisaties, pelgrims, updates)
   - Errors (indien aanwezig)

### Database Verificatie

Na elke workflow run, verifieer in Supabase:

```sql
SELECT
  user_id,
  organisatie_id,
  oude_status,
  nieuwe_status,
  reden,
  update_type,
  created_at
FROM pilgrim_status_updates_log
WHERE update_type = 'cronjob'
  AND created_at >= NOW() - INTERVAL '1 day'
ORDER BY created_at DESC;
```

---

## 🚨 Troubleshooting

### Workflow faalt regelmatig

**Check**:

1. Edge Function logs in Supabase Dashboard
2. GitHub Actions logs voor error messages
3. Verifieer dat GitHub Secrets correct zijn geconfigureerd
4. Check of Edge Function nog gedeployed is

### Geen notificaties ontvangen

**Check**:

1. GitHub → Settings → Notifications → Actions
2. Email preferences in GitHub Settings
3. Check spam folder
4. Verifieer dat je email adres correct is in GitHub

### Badge toont verkeerde status

**Oplossing**:

- Badge update kan 1-2 minuten duren na workflow run
- Refresh de README pagina
- Check of workflow naam exact overeenkomt: "Update Pilgrim Status Daily Cronjob"

---

## 📈 Advanced Monitoring (Optioneel)

### Slack Notificaties

Je kunt Slack notificaties toevoegen via:

- GitHub Apps (bijv. Slack GitHub App)
- Webhooks naar Slack
- GitHub Actions met Slack API

### External Monitoring Services

Integreer met:

- **Sentry**: Voor error tracking
- **Datadog**: Voor metrics en monitoring
- **PagerDuty**: Voor incident management

### Custom Alerts

Voeg custom alerting toe aan de workflow:

```yaml
- name: Send alert on failure
  if: failure()
  run: |
    # Custom alert logic (email, webhook, etc.)
```

---

## ✅ Monitoring Checklist

- [ ] Workflow status badge is zichtbaar in README
- [ ] GitHub Actions notificaties zijn geconfigureerd
- [ ] Je ontvangt emails bij workflow failures
- [ ] Je kunt workflow logs bekijken in GitHub UI
- [ ] Database verificatie queries werken
- [ ] Je weet waar je moet kijken bij problemen

---

## 📚 Meer Informatie

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [GitHub Actions Monitoring](https://docs.github.com/en/actions/monitoring-and-troubleshooting-workflows)
- [Workflow Status Badges](https://docs.github.com/en/actions/monitoring-and-troubleshooting-workflows/adding-a-workflow-status-badge)
