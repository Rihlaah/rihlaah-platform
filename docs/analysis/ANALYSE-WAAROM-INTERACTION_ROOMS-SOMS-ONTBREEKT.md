# Analyse: Waarom worden sommige `interaction_rooms` events genegeerd?

## Context (probleem)

Scenario (desktop):

- Gebruiker klikt meerdere keren op verschillende kamertypes (bijv. 2× “2-persoons”, 3× “3-persoons”).
- In de database zien we **wel** een `interaction_rooms` event voor het eerste kamertype, maar **geen** event voor het tweede kamertype.
- Tegelijk toont `step_1_completed` wél correct beide kamers in metadata → de selectie-state is correct, maar **tracking “lekt”**.

## 1) `hooks/useBookingAnalytics.ts`: debounce/throttle/useCallback?

### Geen debounce/throttle, wél harde deduplicatie per event-type

De hook implementeert **deduplicatie: 1× per sessie per `eventType`** via `useRef` flags en een `deduplicationMap`.

Concreet:

- `interaction_rooms` wordt gekoppeld aan `hasLoggedInteractionRooms`.
- Als `hasLoggedInteractionRooms.current === true`, doet `trackEvent` een **early return** en verstuurt het event niet meer (ook niet met andere metadata).

Gevolg:

- In één sessie kan **slechts één** `interaction_rooms` event in de DB belanden.
- De eerste kamerklik (bijv. 2-persoons) zet de ref op `true`.
- De volgende kamerklik (bijv. 3-persoons) wordt **bewust genegeerd** door deze dedupe.

### `trackEvent` is niet `useCallback`

`trackEvent` is een normale function in de hook (geen `useCallback`). Dat is hier niet het probleem:

- De dedupe flags (`useRef`) blijven bestaan over renders heen.
- Dus her-renders “resetten” de dedupe niet.

### Extra nuance (belangrijk)

De ref wordt **gezet vóór** de daadwerkelijke insert:

- Als de eerste `interaction_rooms` insert faalt (netwerk/RLS/whatever), is de ref toch al `true`.
- Dan worden volgende `interaction_rooms` events alsnog genegeerd → je krijgt mogelijk **0** `interaction_rooms` events voor een sessie, ondanks clicks.

## 2) Race conditions & re-renders (RoomSelectionSection / TabNavigation)

### “State update → re-render → trackEvent verdwijnt” is onwaarschijnlijk

In `RoomSelectionSection.tsx` wordt typisch eerst `updateRoom(...)` gedaan en daarna `trackEvent(...)`.

Belangrijk:

- Een `setState` veroorzaakt geen unmount; de `onClick` handler loopt door.
- Een re-render cancelt een lopende async call niet automatisch.

De symptomatiek (A wel, B niet) matcht veel beter met **deduplicatie** dan met unmount/race.

## 3) Supabase client: fire-and-forget en aborted requests?

### Call-sites zijn “fire-and-forget”

In de UI wordt meestal gedaan:

- `trackEvent(...).catch(console.error)` (geen `await`).

In de hook zelf:

- `trackEvent` doet wél `await logAnalyticsEvent(...)`.

### Abort door navigatie

In theorie kunnen pending requests geaborteerd worden bij navigatie, maar:

- Het probleem treedt op binnen dezelfde stap (kamerselectie), zonder directe navigation.
- Bovendien wordt `step_1_completed` wel gelogd met correcte metadata.

Dit maakt abort/navigatie **niet** de primaire oorzaak voor “A wel, B niet”.

## Conclusie: waar zit het “lek” en waarom A wel en B niet?

**Het lek zit in `useBookingAnalytics.trackEvent`: `interaction_rooms` wordt maar 1× per sessie gelogd.**

Daarom:

- Klik op kamer A → eerste `interaction_rooms` → wordt gelogd.
- Klik op kamer B (kort daarna) → tweede `interaction_rooms` → wordt genegeerd door dedupe (zelfde `eventType`, andere metadata).

Dit verklaart exact het waargenomen gedrag (één kamertype-event wel, andere niet), terwijl `step_1_completed` wél beide kamers kan bevatten.

## Aanwijzing voor mogelijke oplossingsrichting (nog niet geïmplementeerd)

Als het doel is om **per kamertype** of **per roomTypeCountId** te meten, dan moet de dedupe-regel voor `interaction_rooms` aangepast worden (bijv. dedupe per room-id, of aggregatie in metadata), of helemaal verwijderd worden voor `interaction_rooms`.
