# Google Business feature (idea: Premium Plus)

Status 2026-12-28: the package is an idea. Built so far (not committed): a read-only profile check at `/superadmin/business-profile` (SerpApi, `src/lib/businessProfile/`). Prototype: `design/google-profile/index.html`. Prices go into `PRICING.md` only once decided.

Proposal: Premium + €10 a month. Promise: "you do the work, we prepare the rest; you tap to approve."

## Phases

### 1. Works without Google API access
- [ ] Review link and QR code for the contractor's Google profile, shown when a project is finished and sent with the after-job message.
- [ ] Ask the client for photos after the job, with permission to publish them.
- [ ] Photos from a finished project offered for the contractor's `/pro/[slug]` page (contractor picks them).
- [ ] Draft a Google post from the finished project; the contractor copies it into Google.

### 2. After API approval
- [ ] "Connect Google profile" (Google sign-in) and disconnect.
- [ ] Publish drafted posts and photos with one tap.
- [ ] Draft review replies; publish after approval.
- [ ] Profile check: hours, services, description, photos.

### 3. Website sync
- [ ] Show the profile's reviews and photos on `/pro/[slug]`, with Google attribution, unaltered, refreshed at least every 30 days.

## Rules that shape it

- Nothing is published on Google without the contractor's specific prior consent: an approval queue, no auto-posting.
- Ask every client for a review. No rewards, and no showing the Google link only to happy clients (also not based on our own rating page).
- Client photos need permission; no faces, house numbers or private rooms without it.
- API data is stored 30 days at most.
- Tool changes to a client's account are notified within 48 hours; access removable within 7 business days.

Source: https://developers.google.com/my-business/content/policies

## Open

- Is €10 enough? It only works if it runs without manual work. Hands-on setup is a separate one-time fee (idea: €200).
- Contractors without a Google profile: help them create and verify one.
- Ask 5 contractors whether they would pay for it.

## Console as a product (plan, 2026-12-28)

Who for: us (superadmin). Job: find a contractor, see where they stand, win them, and show the improvement.

| Tab | Holds | State |
|---|---|---|
| Businesses | Everyone checked: search, lead / client / former, scores, what was fetched | built |
| New check | Run a check | built |
| Business page | One business: overview, checks, ranking, activity, history, notes | today it is the result on New check |
| Tasks | Per client, the fixes to do and done, with approval | not built |
| Usage | SerpApi searches left and spent per business | not built |

Order: 1. Business page with sections. 2. Lead record (contact, notes, status, linked app user). 3. Report to send to the contractor. 4. Tasks and approvals. 5. Google API connection.

Open decisions: who else uses it besides us; may contractors see their own score in the app; what the report contains; price (see above).

## Needs the owner's connected account (API stage)

As listed by https://serphub.io/help/setting-up-google-business-profile (checked 2026-12-28): customer actions (calls, direction requests, website clicks) and how often the profile appeared in Maps and Search. Public data does not show these.

## Competitor profile: Skuads

Checked 2026-12-28: https://skuads.com/hu/pricing/ and https://skuads.com/hu/

A marketing agency with its own app, for tradespeople and small businesses. The team is in France; the Hungarian pages read as machine translation. Claims 1000+ clients since 2021 and 5.0 from 355 Google reviews (their own figures).

### Plans (per month, without VAT, no commitment)

| Plan | Price | Includes |
|---|---|---|
| Starter | €69 | The app: dashboard (Google reviews, analytics, ads, calls, leads), AI text, image, video and website tools (1710 credits a month), e-mail and SMS campaigns, social media, automations |
| Economic Premium | €119 | Starter + managed Google profile: weekly photos, news posts, categories, services, hours, service area |
| Affaire | €249 | + paid ads on Google, Meta, TikTok |
| First Class | €319 | + website management |

### Relevant add-ons

| Service | Price |
|---|---|
| Google profile set-up and optimisation | €300 once |
| Google profile ongoing support | €49 a month |
| Online booking | €20 a month |
| Website build | from €1,650 once |
| Site maintenance | €70 a month |
| SEO | from €100 a month |
| Social media management | from €300 a month |

### Compared with our idea

| | Skuads | Ours |
|---|---|---|
| Google profile | €49 a month as support, or €119 with the app; €300 set-up | +€10 a month; set-up about €200 (idea) |
| Source of content | Their team and AI tools | The contractor's own finished projects |
| Surveys, quotes, projects | Not listed on these pages | Core product |
| Website | From €1,650 | Free builder |

What to take from them:

- One dashboard showing reviews, calls and visits, so the client sees what they pay for.
- A one-time set-up fee next to the monthly price.
- Weekly photos and posts as a concrete, countable promise.

Do not compete on: managed ads, video production, social media management. They need staff.

Our angle: cheaper and automatic from work already done, in real Hungarian. Their price includes people's time; at €10 we cannot offer that.
