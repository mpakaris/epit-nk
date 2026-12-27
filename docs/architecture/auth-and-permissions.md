# Auth and permissions

Related: [/security.md](../../security.md) (open findings), [collectives](collectives.md), [payments](payments.md). Tiers: [/PRICING.md](../../PRICING.md).

## Authentication

- Supabase Auth (email/password, OAuth). API routes call `createClient()` from `@/lib/supabase/server` and `auth.getUser()`.
- Data access then uses `createAdminClient()` (service role, bypasses RLS). **The route code is the permission layer.** RLS and the revoked `anon`/`authenticated` grants (134-138, 141) only close direct REST access.
- The DB trigger `handle_new_user` (latest version: 230) creates a plain `user` profile and, for a first-time email, a trial plus the inclusive collective. It never reads role or collective from signup metadata.
- Roles and memberships are set only by server routes. `api/admin/reset-password` and `delete-user` are superadmin only; only a superadmin can create a platform `admin`.
- Middleware is `src/proxy.js` (locale rewrite; renews the session for `/superadmin` pages; guards "view as user"). It does not authorize. Public pages are listed in `src/lib/publicRoutes.js`; update the proxy matcher too.
- The client portal has its own login: email code, then a signed `portal_session` cookie (`src/lib/portalSession.js`, 48 h). It is not a Supabase session.

## Roles

| Role | Where | Can |
|---|---|---|
| `superadmin` | `profiles.role` | the console, view as user |
| `user` | `profiles.role` | own personal data |
| `owner` | `collective_members.role` | full access to collective documents |
| `contributor` | `collective_members.role` | add own work, edit or delete only own entries |

A membership check needs `status = 'active'` **and**, for document mutations, the role:

```js
const isOwner = doc.owner_id === user.id || doc.created_by === user.id;
const isKollektivOwner = memberRole === 'owner';
```

Client helpers: `canMutateDoc`, `canMutateEntry` (`src/lib/permissions.js`). Survey access also covers personal surveys linked to a collective quote (`src/lib/surveyAccess.js`). `user_id` / `created_by` on inserts always come from the session.

## Feature gates

`src/lib/featureGates.js` holds the rules (`FEATURE_GATES`), `getEffectiveTier` and nothing else. Server: `checkGate` / `documentCreateBlock` (`src/lib/checkGate.js`) and `aiPromptBlock` (`src/lib/aiGate.js`). Superadmin always passes. Change a tier rule only in `featureGates.js`.

Other guards: `checkCollectiveStatus` (`src/lib/collectiveGuard.js`) blocks writes to a collective that is not `active`. Section, item and media limits are in `src/lib/subscriptionLimits.js` with values from `pricing_config`.

## Read-only documents

A user who drops to Free keeps all documents, but only the seeds stay editable.

| Step | Code |
|---|---|
| Make sure seeds exist (never while viewing as a user) | `src/lib/seedPersonalDocs.js`, also from `GET /api/entity/data` |
| Lock non-seed personal surveys, quotes, projects; freeze the inclusive collective | `applyDowngradeLock` (`src/lib/downgradeLock.js`) |
| Unlock on Basic or Premium | `clearDowngradeLock` |
| Catch-up for expired trials and missed events | `GET /api/auth/profile` (own profile only) |

Rules:

- Read-only documents can be deleted as a whole, never changed. Seeds cannot be deleted (surveys route checks `is_seed`).
- Every mutation of a document **or a sub-resource** must call `readOnlyResponse(doc, role)` or `checkReadOnly(admin, table, id, role)` (`src/lib/readOnlyGuard.js`), or check `is_read_only` itself. Superadmin bypasses.
- A type whose seed could not be created is not locked.
- The WhatsApp agent does not check `is_read_only` (known gap).

## Superadmin console

`src/app/superadmin` is its own app (no locale segment, no `AppContext`). Its layout reads the role from the database: signed out goes to `/login`, anyone else to `/dashboard`. Every `/api/superadmin/` route checks the role itself (`requireSuperadmin()`). `AppContext` sends a superadmin who opens a product page to the console. Product API routes still let a superadmin pass (open task).

## View as user

The superadmin sees the app exactly as a user does because the browser holds a real session of that user. Permissions, workspaces and data need no special code.

| Step | What happens |
|---|---|
| Start | `POST /api/superadmin/impersonation { userId }`. Refused for a superadmin, deleted, banned or unconfirmed account. The session is made with `generateLink` + `verifyOtp` (no email is sent) |
| While viewing | The proxy sees every API call carrying the marker cookie: writes get 403 `VIEW_ONLY`, automatic ones (audit, read markers) a quiet 204. After 60 minutes reads are refused too |
| Exit | `POST /api/superadmin/impersonation/exit` (plain form). Ends the user's session with local scope, restores the superadmin from the stashed refresh token, restores the user's workspace. If that fails: signed out, to `/login` |

Cookies: `vu_mode` (httpOnly, makes the session view-only), `vu_stash` (httpOnly, only sent to the impersonation routes), `vu_label` (name and expiry for the bar).

Exceptions to view-only: switching workspace (`PATCH /api/auth/context`), put back on exit; if the view is abandoned without Exit it stays switched.

Limits: view-only protects against accidents, it is not a security boundary (the session can call Supabase directly). The user's "last sign-in" also shows these visits.

`contextSwitching` drives the desktop workspace spinner. Do not use `dataReady` for that (it shows the full-screen loading gate).
