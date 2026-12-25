# Collectives

A shared workspace. Collective features are Premium only; see [/PRICING.md](../../PRICING.md). Roles: [auth and permissions](auth-and-permissions.md#roles).

## Lifecycle

`collectives.status`: `not_activated` → `active` → `frozen` → `deleted`.

- An owner can have only one `not_activated` collective (409).
- The **inclusive** collective (`is_inclusive`) belongs to the owner's Premium. It is created on trial or Premium grant, frozen when Premium ends (also on Basic) and unfrozen when Premium returns.
- Paid collectives have their own Creem subscription. They are not unfrozen by a personal plan.
- Falling to Free: `active` owned collectives are frozen and `not_activated` ones deleted (webhook), pending invitations retracted.
- Writes to a non-active collective are blocked by `checkCollectiveStatus`.

Member seat limits (without the owner) are hardcoded in `api/collectives/[id]/invite` by `collective_tier`.

## Invitations

| Step | Route | Notes |
|---|---|---|
| Invite / resend | `POST /api/collectives/[id]/invite` | Premium, active collective, seat limit (403). Creates a `pending` row with a secret token and sends the email |
| Open link | `/invitations/[token]` | public page; `?decline=1` declines immediately |
| Accept | `POST /api/invitations/[token]/accept` | session email must match; 410 retracted, 409 not pending; member becomes `contributor`, `active` |
| Register and accept | `POST /api/invitations/[token]/register` | for a new email; 409 `ALREADY_EXISTS` otherwise |
| Decline | `POST /api/invitations/[token]/decline` | no auth, the token identifies |
| Retract | `DELETE /api/collectives/invitations/[id]` | owner or admin |

A partial unique index allows one `pending` invitation per `(collective_id, email)`.

`POST /api/collectives/[id]/members` also exists and adds a registered user as `active` **without consent** (see [/security.md](../../security.md)).

## Members

| Action | Effect |
|---|---|
| Block | `status = 'blocked'`, the member's active workspace is cleared, email sent |
| Unblock | `status = 'active'` |
| Remove / leave | row deleted, email to the member or the owner |
| Account deletion | owners are notified, profile soft-deleted, auth user banned |

Route for block and remove: `/api/collectives/[id]/members/[memberId]`. Member status values: `invited` (legacy), `active`, `blocked`, `retracted`, `left` (the last two need migration 213).

Moving documents between workspaces goes through `transfer_requests` (`/api/transfer-requests`); a daily cron expires old requests.
