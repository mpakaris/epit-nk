# Pricing Database — Áradatbázis

## What it is
A live database of material and product prices scraped from Hungarian supplier websites. Contractors can search the database to find current prices for materials used in quotes and surveys, eliminating manual price lookups.

## The problem it solves
Material prices change constantly. Contractors either use outdated prices from memory or spend time manually checking supplier websites. The Pricing DB gives instant access to current market prices within the quoting workflow.

## Key functionality

- **Product search** — search by name, category, or trade. Results include current price, unit, and source URL.
- **Price history** — track how a product's price has changed over time.
- **In-quote integration** — search and insert a product price directly while editing a quote or survey entry.
- **Multi-supplier** — prices sourced from multiple Hungarian building material suppliers.
- **Automated scraping** — prices updated overnight via a scheduled scraping pipeline.
- **BOM (Bill of Materials)** — generate a material cost estimate from a section's item list.

## Availability

| Tier | Access |
|---|---|
| Free | ❌ |
| Basic | ❌ |
| Trial / Premium | ✅ |

## Routes
- `/api/pricing/products` — product search endpoint
- `/api/pricing/probe` — price probe for a specific product
- `/superadmin/pricing-db` — admin view of scraping runs and coverage
