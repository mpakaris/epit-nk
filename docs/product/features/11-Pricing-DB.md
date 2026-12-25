# Material price database

Product prices collected from Hungarian supplier websites. This is not subscription pricing.

## What users get

- Product search while editing survey items, quote items and template entries (`/api/sablonok/product-search`), mobile only.
- AI quote and survey pricing picks matching products (`lib/surveyPricing.js`).

## What is superadmin only

- Scraping runs, started by hand from `/superadmin/pricing-db`. There is no scheduled scraping.
- `/api/pricing/*`, including a proof-of-concept bill of materials.

There is no price history view for users.

Technical design: [knowledge and pricing databases](../../architecture/knowledge-and-pricing-db.md).
