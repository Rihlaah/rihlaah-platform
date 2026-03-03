---
paths:
  - 'components/**'
  - 'app/**/*.tsx'
---

# shadcn/ui Component Patterns

## Installation

```bash
npx shadcn@latest add [component]
```

Components install to `components/ui/`

## Semantic Variants

```tsx
<Button variant="default">Primary action</Button>
<Button variant="outline">Secondary action</Button>
<Button variant="destructive">Delete action</Button>
<Button variant="ghost">Subtle action</Button>
```

## Composition

Compose shadcn components; avoid heavy style overrides:

```tsx
<Card>
  <CardHeader>
    <CardTitle>Title</CardTitle>
    <CardDescription>Description</CardDescription>
  </CardHeader>
  <CardContent>{content}</CardContent>
</Card>
```

## Accessibility

- Buttons: descriptive text or `aria-label`
- Forms: labels with `htmlFor` matching input `id`
- Icon buttons: `<Button size="icon" aria-label="Edit">`
- Use semantic HTML (`<button>`, `<a>`, not `<div onClick>`)
