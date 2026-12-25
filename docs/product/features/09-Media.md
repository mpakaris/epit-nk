# Media: photos, videos, drawings, voice notes

## What it does

- Photos on survey rooms, quote sections and project diary or expense records.
- Images are resized and compressed to WebP in the browser (`lib/mediaGate.js`); this is lossy.
- Short videos.
- Drawings on a blank canvas (not on top of a photo); they can be copied from survey to quote.
- Voice notes and recordings for transcription.
- Files are stored in Cloudflare R2.

## Access

Limits per plan are in [PRICING.md](../../../PRICING.md). In a collective the owner's plan applies.
