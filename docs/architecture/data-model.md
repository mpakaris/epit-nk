# Data model

Supabase Postgres. Source of truth: `supabase/migrations/`. Migrations are applied by hand in the SQL Editor, in numeric order. There is no runner and no record in the repo of what is applied to a given database.

Related: [auth and permissions](auth-and-permissions.md), [collectives](collectives.md), [payments](payments.md).

## Workspaces and scoping

| Workspace | Row shape | Query filter |
|---|---|---|
| Personal | `owner_id = user`, `collective_id IS NULL` | `.eq('owner_id', id).is('collective_id', null)` |
| Collective | `collective_id = X` | `.eq('collective_id', X)` |

`profiles.active_collective_id` holds the current workspace (`NULL` = personal). `clients` are always personal, never collective (GDPR). The old `entities` / `memberships` model was dropped (052, 139).

## Core documents

| Table | Children | Notes |
|---|---|---|
| `surveys` | `survey_entries` (rooms), `survey_entry_items` (line items), `survey_media`, `survey_drawings` | `voice_notes` on survey and entry |
| `quotes` | `quote_sections`, `quote_entries`, `quote_drawings`, `quote_client_comments` | optional `survey_id` |
| `projects` | `project_rooms`, `project_members`, `labour_entries`, `invoices`, `invoice_media`, `invoice_section_splits`, `payment_plan_items`, `payment_item_files`, `diary_entries`, `diary_photos`, `diary_share_tokens` | optional link from a quote |
| `clients` | | |
| `pre_checks` | `pre_check_media` | status `pending`, `submitted`, `closed` |
| `media_items` | | shared media rows for quotes and projects |

`survey_items` (130) is dead: migration 140 drops it. Line items are `survey_entry_items`.

### Flags on surveys, quotes, projects

- `deleted_at`: soft delete. Never hard-delete documents, clients, invoices, diary entries or ideas. Sub-records (entries, items) may be hard-deleted.
- `is_seed`: the pre-filled personal document, one per type. Unique per owner among live personal rows (212).
- `is_read_only`: downgrade lock. See [auth and permissions](auth-and-permissions.md#read-only-documents).

`jobs` (migrations 216, 217, 219) is the project card that pre-checks, surveys, quotes and projects share through `job_id`. It has a workspace, an optional `title` and `closed_at`, and since 219 the project's `client_id` (copied to its documents by triggers) and `client_locked_at` (set when an offer is sent). A trigger gives every new document a job. It grants no access to its documents.

## Module flow

Pre-check (client questionnaire by token) → Survey (rooms, measurements, items) → Quote (sections, entries; status `draft`, `sent`, `accepted`, `rejected`) → Project (costs, labour, diary, payment plan). Every step is optional.

- Survey → Quote: `POST /api/quotes/[id]/import-survey` (optional `entry_ids[]` imports selected rooms).
- Quote accept → Project: `POST /api/quotes/[id]/accept`.
- Pre-check → Survey/Quote: only navigates to the create screen. No data is carried over.
- Quote creation in the UI must use `createQuote` from AppContext; a raw `fetch` leaves the new quote out of local state.

## Shared media

Files live in Cloudflare R2. One object can be referenced by `survey_media.drive_file_id` and by `media_items.r2_key`. It is deleted from R2 only when no row references it (`src/lib/mediaUsage.js`).

## Other table groups

| Group | Tables |
|---|---|
| Accounts | `profiles`, `trial_emails`, `password_reset_tokens` |
| Billing | `subscriptions`, `pricing_config` (limits and keys, not prices you should quote; see [/PRICING.md](../../PRICING.md)) |
| Collectives | `collectives`, `collective_members`, `collective_invitations`, `transfer_requests` |
| Messaging | `threads`, `messages`, `notifications`, `portal_otps`, `email_logs` |
| WhatsApp | `wa_accounts`, `wa_conversations`, `wa_messages`, `wa_processing_queue`, `subbie_project_assignments` |
| AI | `ai_usage` (monthly quota), `wa_ai_usage` (call log, WA and web), `wa_ai_calls`, `wa_ai_rates`, `wa_ai_rate_history` |
| Templates | `templates`, `template_entries`, `uploaded_quotes`, `template_usage_events` |
| Price and knowledge DB | `pricing_*`, `labour_rates`, `knowledge_base` |
| Website | `user_websites`, `website_sections`, `website_contact_leads`, `image_library` |
| Other | `appointments`, `ideas`, `audit_logs`, `trades`, `catalogue_items`, `demo_events` |

## Rules for new tables

1. Enable RLS and add the restrictive `deny_all_direct_access` policy for `anon, authenticated`.
2. Index `(owner_id, deleted_at) WHERE collective_id IS NULL` and `(collective_id, deleted_at) WHERE collective_id IS NOT NULL`.
3. User content gets `deleted_at TIMESTAMPTZ DEFAULT NULL`.

## Moving a project to a team

One document moves its whole project card (`move_card_to_collective`, migrations 243 and 244). Never team to personal. When the owner changes (an accepted co-worker request), no client data goes along: client link, pre-check contact, mailed addresses in the history and the visitor's name in website titles are removed. Decided to go along: uploaded invoice files (the sender chose to hand the project over) and the work address.
