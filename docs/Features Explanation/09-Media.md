# Media — Fotók & Videók

## What it is
Photo and video upload for surveys, quotes, and project diary entries. Images are compressed to WebP client-side before upload. Files are stored in Cloudflare R2.

## The problem it solves
Contractors document site conditions and completed work with their phone camera. Without a structured upload system, photos end up in WhatsApp chats and are impossible to find later. Media attached to documents creates a permanent, organised record.

## Key functionality

- **Photo upload** — attach photos to any section of a survey, quote, or project diary entry.
- **WebP compression** — images are converted to WebP in-browser before upload, reducing storage and bandwidth without quality loss. Max input size: 20 MB per photo.
- **Sketches** — draw freehand on top of a photo (floor plan annotations, measurements, markings).
- **Video upload** — attach short videos to Premium sections (10 MB max per video, 5 videos per document).
- **Section limit + document total limit** — prevents one section from monopolising the allowance.
- **Collective context** — owner's limits apply to all contributors regardless of their personal tier.

## Limits by tier

| Tier | Photos / section | Photos / document | Videos |
|---|---|---|---|
| Free | ❌ | ❌ | ❌ |
| Basic | 10 | 20 total | ❌ |
| Trial / Premium | 25 | 100 total | 5 (10 MB each) |

## Storage
Files stored in Cloudflare R2 via `media_items` table. Each file has an `owner_id`, document reference, section reference, and signed URL for display.
