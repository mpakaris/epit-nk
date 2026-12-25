# Collectives — Kollektívák

## What it is
A shared workspace for a small team of contractors (owner + contributors). All members see and contribute to the same surveys, quotes, projects, and diary entries within the collective. The collective has its own subscription separate from personal accounts.

## The problem it solves
Two or three contractors working together on a job share photos via WhatsApp, have no shared quote, and argue about who invoiced what. A collective gives the team a single shared workspace — one quote, one project, one record — while keeping individual personal workspaces intact.

## Key functionality

- **Shared workspace** — all collective documents are visible to all members.
- **Role-based access** — Owner has full control; Contributors can add entries and media but cannot create/delete documents or change quote status.
- **Workspace switching** — contractors switch between personal and collective workspaces via the pod strip (mobile) or sidebar (desktop). Data loads per workspace context.
- **Invitation flow** — owner invites contributors by email. Invitees accept via a unique link.
- **Seat management** — owner pays per seat (1.500 Ft/seat/month). Both active and pending-invite members count.
- **Inclusive collective** — every Premium account gets 1 collective (owner + 1 seat) included. Auto-created on first Premium activation.
- **Frozen state** — if Premium lapses, the collective freezes: all members read-only until Premium is restored.
- **Client data isolation** — clients always belong to the individual (personal workspace), never to the collective. GDPR-safe.

## Roles

| Role | Can do |
|---|---|
| Owner | Everything: create/delete docs, invite/remove members, send quotes, change status |
| Contributor | Add own diary entries, upload media, add items to existing sections |

## Availability

| Tier | Collectives |
|---|---|
| Free | ❌ |
| Basic | ❌ |
| Trial / Premium | 1 inclusive (owner + 1 seat); extra seats at 1.500 Ft/seat/mo |

## Statuses
| Status | Meaning |
|---|---|
| `not_activated` | Created, never paid |
| `active` | Live and paid |
| `frozen` | Premium lapsed; all members read-only |
| `deleted` | Soft-deleted |

## Routes
- `/kollektivak` — collective management
- `/api/collectives` — CRUD + invitations
- `/invitations/[token]` — invitation accept page
