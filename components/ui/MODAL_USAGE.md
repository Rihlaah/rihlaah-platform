# Modal Components Usage Guide

## StandardModal

Een herbruikbare modal component met consistente styling voor alle modals in de applicatie.

### Basis Gebruik

```tsx
import StandardModal from '@/components/ui/StandardModal'

function MyComponent() {
  const [showModal, setShowModal] = useState(false)

  return (
    <>
      <button onClick={() => setShowModal(true)}>
        Open Modal
      </button>
      
      <StandardModal
        isOpen={showModal}
        title="Mijn Modal Titel"
        onClose={() => setShowModal(false)}
      >
        <p>Hier komt de content van je modal</p>
      </StandardModal>
    </>
  )
}
```

### Props

- `isOpen: boolean` - Of de modal zichtbaar is
- `title: string` - De titel van de modal (geel, gecentreerd)
- `children: ReactNode` - De content van de modal
- `onClose: () => void` - Functie die wordt aangeroepen bij sluiten
- `showCloseButton?: boolean` - Of de sluiten button getoond wordt (default: true)
- `closeButtonText?: string` - Tekst van de sluiten button (default: 'Sluiten')
- `maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'` - Maximale breedte (default: '2xl')

### Voorbeelden

#### Simpele Informatie Modal
```tsx
<StandardModal
  isOpen={showInfoModal}
  title="Informatie"
  onClose={() => setShowInfoModal(false)}
>
  <p className="text-center text-gray-600">
    Dit is een simpele informatie modal.
  </p>
</StandardModal>
```

#### Modal met Lijst
```tsx
<StandardModal
  isOpen={showListModal}
  title="Selecteer Item"
  onClose={() => setShowListModal(false)}
>
  <div className="space-y-3 max-h-[400px] overflow-y-auto">
    {items.map(item => (
      <div key={item.id} className="p-3 border rounded-lg">
        <p>{item.name}</p>
      </div>
    ))}
  </div>
</StandardModal>
```

#### Modal zonder Sluiten Button
```tsx
<StandardModal
  isOpen={showModal}
  title="Loading..."
  onClose={() => {}}
  showCloseButton={false}
>
  <div className="text-center">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-500 mx-auto"></div>
    <p className="mt-4">Bezig met laden...</p>
  </div>
</StandardModal>
```

## ConfirmationModal

Een gespecialiseerde modal voor bevestigingen, gebouwd op StandardModal.

### Basis Gebruik

```tsx
import ConfirmationModal from '@/components/ui/ConfirmationModal'

function MyComponent() {
  const [showConfirm, setShowConfirm] = useState(false)

  const handleConfirm = () => {
    // Uitvoeren van actie
    console.log('Bevestigd!')
    setShowConfirm(false)
  }

  return (
    <>
      <button onClick={() => setShowConfirm(true)}>
        Verwijderen
      </button>
      
      <ConfirmationModal
        isOpen={showConfirm}
        title="Bevestig Actie"
        message="Weet je zeker dat je dit wilt doen?"
        onConfirm={handleConfirm}
        onCancel={() => setShowConfirm(false)}
      />
    </>
  )
}
```

### Props

- `isOpen: boolean` - Of de modal zichtbaar is
- `title: string` - De titel van de modal
- `message: string` - Het bericht dat getoond wordt
- `confirmButtonText?: string` - Tekst van bevestigen button (default: 'Bevestigen')
- `cancelButtonText?: string` - Tekst van annuleren button (default: 'Annuleren')
- `onConfirm: () => void` - Functie bij bevestigen
- `onCancel: () => void` - Functie bij annuleren
- `isLoading?: boolean` - Of de modal in loading state is
- `requireTextInput?: boolean` - Of tekst input vereist is
- `confirmationText?: string` - Tekst die getypt moet worden

### Voorbeelden

#### Simpele Bevestiging
```tsx
<ConfirmationModal
  isOpen={showDelete}
  title="Item Verwijderen"
  message="Weet je zeker dat je dit item wilt verwijderen?"
  confirmButtonText="Verwijderen"
  onConfirm={handleDelete}
  onCancel={() => setShowDelete(false)}
/>
```

#### Bevestiging met Tekst Input
```tsx
<ConfirmationModal
  isOpen={showDelete}
  title="Gevaarlijke Actie"
  message="Dit kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
  confirmButtonText="Verwijderen"
  requireTextInput={true}
  confirmationText="verwijder"
  onConfirm={handleDelete}
  onCancel={() => setShowDelete(false)}
/>
```

#### Bevestiging met Loading State
```tsx
<ConfirmationModal
  isOpen={showSave}
  title="Opslaan"
  message="Wil je de wijzigingen opslaan?"
  confirmButtonText="Opslaan"
  isLoading={saving}
  onConfirm={handleSave}
  onCancel={() => setShowSave(false)}
/>
```

## Styling

Alle modals gebruiken dezelfde styling:
- Doorzichtige achtergrond: `rgba(0, 0, 0, 0.2)`
- Witte modal met afgeronde hoeken: `rounded-2xl`
- Gele titel: `text-yellow-500`
- Gele buttons met witte tekst
- Click-outside-to-close functionaliteit
- Responsive design

## Tips

1. **Gebruik StandardModal** voor alle nieuwe modals
2. **Gebruik ConfirmationModal** voor bevestigingen
3. **Houd content kort** - gebruik scroll voor lange lijsten
4. **Test op mobile** - modals zijn responsive
5. **Gebruik loading states** voor async operaties
