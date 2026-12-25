# Auth and permissions

Related: [/security.md](../../security.md) (open findings), [collectives](collectives.md), [payments](payments.md). Tiers: [/PRICING.md](../../PRICING.md).

## Authentication

- Supabase Auth (email/password, OAuth). API routes call `createClient()` from `@/lib/supabase/server` and `auth.getUser()`.
- Data access then uses `createAdminClient()` (service role, bypasses RLS). **The route code is the permission layer.** RLS and the revoked `anon`/`authenticated` grants (134-138, 141) only close direct REST access.
- The DB trigger `handle_new_user` (latest version: 214) creates a plain `user` profile and, for a first-time email, a trial plus the inclusive collective. It never reads role or collective from signup metadata.
- Roles and memberships are set only by server routes. `api/admin/reset-password` and `delete-user` are superadmin only; only a superadmin can create a platform `admin`.
- Middleware is `src/proxy.js` (locale rewrite only, no auth). Public pages are listed in `src/lib/publicRoutes.js`; update the proxy matcher too.
- The client portal has its own login: email code, then a signed `portal_session` cookie (`src/lib/portalSession.js`, 48 h). It is not a Supabase session.

## Roles

| Role | Where | Can |
|---|---|---|
| `superadmin` | `profiles.role` | everything, god mode |
| `admin` | `profiles.role` | legacy role; still allowed on `/api/admin/*` |
| `user` | `profiles.role` | own personal data |
| `owner`, `admin` | `collective_members.role` | full access to collective documents |
| `contributor` | `collective_members.role` | add own work, edit or delete only own entries |

A membership check needs `status = 'active'` **and**, for document mutations, the role:

```js
const isOwner = doc.owner_id === user.id || doc.created_by === user.id;
const isKollektivOwner = memberRole === 'owner' || memberRole === 'admin';
```

Client helpers: `canMutateDoc`, `canMutateEntry` (`src/lib/permissions.js`). Survey access also covers personal surveys linked to a collective quote (`src/lib/surveyAccess.js`). `user_id` / `created_by` on inserts always come from the session.

## Feature gates

`src/lib/featureGates.js` holds the rules (`FEATURE_GATES`), `getEffectiveTier` and nothing else. Server: `checkGate` / `documentCreateBlock` (`src/lib/checkGate.js`) and `aiPromptBlock` (`src/lib/aiGate.js`). Superadmin always passes. Change a tier rule only in `featureGates.js`.

Other guards: `checkCollectiveStatus` (`src/lib/collectiveGuard.js`) blocks writes to a collective that is not `active`. Section, item and media limits are in `src/lib/subscriptionLimits.js` with values from `pricing_config`.

## Read-only documents

A user who drops to Free keeps all documents, but only the seeds stay editable.

| Step | Code |
|---|---|
| Make sure seeds exist (never during impersonation) | `src/lib/seedPersonalDocs.js`, also from `GET /api/entity/data` |
| Lock non-seed personal surveys, quotes, projects; freeze the inclusive collective | `applyDowngradeLock` (`src/lib/downgradeLock.js`) |
| Unlock on Basic or Premium | `clearDowngradeLock` |
| Catch-up for expired trials and missed events | `GET /api/auth/profile` (own profile only) |

Rules:

- Read-only documents can be deleted as a whole, never changed. Seeds cannot be deleted (surveys route checks `is_seed`).
- Every mutation of a document **or a sub-resource** must call `readOnlyResponse(doc, role)` or `checkReadOnly(admin, table, id, role)` (`src/lib/readOnlyGuard.js`), or check `is_read_only` itself. Superadmin bypasses.
- A type whose seed could not be created is not locked.
- The WhatsApp agent does not check `is_read_only` (known gap).

## Superadmin god mode

Identities in AppContext: `currentUser` is always the superadmin's own profile; `impersonating` is the target; effective user = `impersonating || currentUser`. `isSuperAdmin` comes from `currentUser.role` only.

State: cookies `god_mode_user` and `god_mode_entity` (set by JS, readable by JS) and `sessionStorage.god_mode`. Code: `src/context/actions/godModeActions.js`, `src/lib/godMode.js`.

| Rule | Detail |
|---|---|
| GM-1 | Init calls `/api/auth/profile?real=1`, so the cookie never replaces the SA profile |
| GM-2 | Start: fetch target, set state and cookies, load `/api/entity/data`, navigate |
| GM-3 | `setActiveContext` writes the DB; while impersonating, AppContext routes to `switchImpersonatingContext` (cookie only) |
| GM-4 | Audit with `userId = real SA` and `details.on_behalf_of` |
| GM-5 | `resolveEffectiveUserId` only on routes that must serve both the user and an impersonating SA |
| GM-7 | SA language switch writes the `NEXT_LOCALE` cookie only |
| GM-8 | Stop: clear state and cookies, reload SA data, go to `/superadmin` |

Routes currently using `resolveEffectiveUserId`: `auth/profile`, `workspace/combined`, `website` (+ `leads`, `leads/unread`, `upload`), `collectives/invitations`, `collectives/my-invitations`. `entity/data`, `collectives` and some server pages (dashboard, project detail, admin projects) read the cookies directly. Do not add more without a reason.

`contextSwitching` drives the desktop workspace spinner. Do not use `dataReady` for that (it shows the full-screen loading gate).
