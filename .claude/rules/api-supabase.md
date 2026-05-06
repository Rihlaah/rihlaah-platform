---
paths:
  - 'app/api/**'
  - 'lib/**'
---

# API & Supabase Patterns

## Supabase Client Usage

- **Server-side (API routes, Server Actions):** Use `supabaseAdmin` from `lib/supabaseAdminClient.ts`
- **Client-side (browser components):** Use `supabase` from `lib/supabaseClient.ts`
- **NEVER** create inline `createClient(URL, SERVICE_ROLE_KEY)` in API routes
- **NEVER** import `supabaseClient.ts` (browser client) in server-side code

## API Route Structure

Every API route handler should follow this pattern:

1. Parse and validate input
2. Authenticate/authorize the request
3. Call service/repository logic
4. Return a safe response (no internal details)

## Error Responses

- **NEVER** return `error.message`, `error.stack`, `rpcError.details`, or `rpcError.hint` to the client
- Return generic user-facing messages only
- Log the full error server-side with `console.error`

```typescript
// BAD
return NextResponse.json({ error: error.message, details: rpcError.hint }, { status: 500 });

// GOOD
console.error('[booking/create] RPC error:', rpcError);
return NextResponse.json({ error: 'Er is een fout opgetreden' }, { status: 500 });
```

## Environment Variables

- **NEVER** use fallback values for secrets: `process.env.SECRET || 'default'`
- **ALWAYS** throw if a required secret is missing
- Public vars (`NEXT_PUBLIC_*`) are fine with fallbacks

## Naming Conventions

- Database columns and types: American English with a 'z' (`organization`, `pilgrim`, `trip`, `booking`); never Dutch, never British (`organisation`).
- Code variables and functions: English (matching the column names).
- UI text: Dutch.
- URL slugs (`/dashboard/organisator/...`, `/api/organisaties/...`, `/mijn-organisatie`): stay Dutch — they are user-facing routes.
