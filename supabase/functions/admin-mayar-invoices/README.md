# admin-mayar-invoices

Admin-only Edge Function used by the admin Orders page (`listAllInvoicesForAdmin`
in `artifacts/markaz-fiqh/src/lib/db.ts`). It lists Mayar invoices server-side via
Mayar API v2 (`GET /hl/v2/invoices`, cursor pagination, up to 1000 newest invoices),
so the Mayar API key never reaches the browser.

- Auth: caller's Supabase JWT; caller must have `user_profiles.is_admin = true` (else 401/403).
- Response: `{ invoices: [...], truncated: boolean }`. On Mayar failure → 502; the
  admin page then still shows Supabase invoices.

## Owner checklist (do in this order)

1. **Rotate the leaked key.** The old key was hardcoded in the frontend and is in
   every deployed JS bundle and in git history. At https://web.mayar.id/api-keys,
   revoke it and create a new one (Read & Write is required by `checkout`, which
   creates invoices).
2. **Store the new key as a Supabase secret** (never as a `VITE_` var):
   ```bash
   supabase secrets set MAYAR_API_KEY=<new-key> --project-ref butibupkkgiujnaoietc
   ```
   Optional: `MAYAR_BASE_URL` (defaults to `https://api.mayar.id`).
3. **Deploy the function:**
   ```bash
   supabase functions deploy admin-mayar-invoices --project-ref butibupkkgiujnaoietc
   ```
   Keep JWT verification on (the default); do not pass `--no-verify-jwt`.
   Also redeploy the functions that bundle `_shared/mayar.ts`, which now uses Mayar v2
   for creating (`POST /hl/v2/invoices/create`) and closing
   (`POST /hl/v2/products/{id}/closed`) invoices:
   ```bash
   supabase functions deploy checkout mayar-webhook payment-status --project-ref butibupkkgiujnaoietc
   ```
4. **Remove `VITE_MAYAR_API_KEY`** from Vercel (and any `.env*`), then redeploy the
   frontend so the old bundle stops being served.
5. Open Admin → Orders and check the Mayar invoices appear. Make one real checkout
   and confirm the payment page opens and the class unlocks after payment.
