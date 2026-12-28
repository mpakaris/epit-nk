# Account, plan gates and billing

## Signup, login, settings

| ID | Case | Expected | Plan | On | How |
|---|---|---|---|---|---|
| AUTH-01 | Sign up with a new address | Confirmation mail arrives; 14 day trial starts | T | M D | A |
| AUTH-02 | First-use setup: language, currency | Saved; currency cannot be changed later | T | M D | A |
| AUTH-03 | New account content | 1 starter survey, quote and project | T | M D | A |
| AUTH-04 | Sign up with an existing address | Clear translated message | - | M D | A |
| AUTH-05 | Sign up, then delete, then sign up again (email and Google) | Registers again and starts on Free, no trial, nothing of the old account | F | M | A |
| AUTH-06 | Login: wrong password, empty fields | Translated error (known: raw English text) | P | M D | A |
| AUTH-07 | Password reset by email | Mail arrives; new password works, old one does not | P | M D | A |
| AUTH-08 | Reset link used twice or altered | Refused with a message | P | M | A |
| AUTH-09 | Change password while signed in | Works | P | M D | A |
| AUTH-10 | Sign out, then open a protected URL | Sent to login | P | M D | A |
| AUTH-11 | First app load of a new account: welcome dialog | Fits phone and desktop; says the trial ends on Free | M D | A |
| SET-01 | Edit personal and company data | Saved; shown on quote and print view | P | M D | A |
| SET-02 | Quote defaults and terms PDF | Used by a new quote; PDF opens | P | M D | A |
| SET-03 | Terms upload: wrong type, too large | Refused with a message | P | M | A |
| SET-04 | Switch HU, DE, EN on every main screen | No untranslated or missing-key text | P | M D | A |
| SET-05 | Delete account | Removed at once; cannot sign in | new | M | A |
| SET-06 | Audit log after account deletion, and after 12 months | No personal data left at once; rows older than 12 months removed by the daily job | — | — | A |

## Plan gates

Run for each plan. Blocked means: upgrade prompt on screen **and** API answers 403 when called directly.

| ID | Action | F | B | P | On |
|---|---|---|---|---|---|
| GATE-01 | Create survey | blocked | yes | yes | M D |
| GATE-02 | Create quote | blocked | yes | yes | M D |
| GATE-03 | Create project | blocked | yes | yes | M D |
| GATE-04 | Create through duplicate, accept, appointment | blocked | yes | yes | M D |
| GATE-05 | Pre-Check | blocked | blocked | yes | M |
| GATE-06 | AI dictation, generation, OCR | blocked | blocked | yes | M D |
| GATE-07 | Video upload | blocked | blocked | yes | M D |
| GATE-08 | Create or edit appointment | blocked (view, delete ok) | yes | yes | M D |
| GATE-09 | Send or copy portal link | blocked | yes | yes | M D |
| GATE-10 | Own templates | read-only | 5 | unlimited | M D |
| GATE-11 | Apply default templates | yes | yes | yes | M |
| GATE-12 | Upload past quotes | blocked | yes | yes | M |
| GATE-13 | AI templates from uploads | blocked | once | yes | M |
| GATE-14 | Website images, extra services, phone buttons | blocked | blocked | yes | M D |
| GATE-15 | Collectives | blocked | blocked | yes | M D |
| GATE-16 | After-sales emails | blocked | yes | yes | M |
| GATE-17 | 11th section in a personal document | - | blocked | yes | M D |
| GATE-18 | 11th photo in a section, 21st in a document | no photos | blocked | allowed to 25 / 100 | M |
| GATE-19 | 21st AI call of the month | - | - | refused (429) with a message | M |
| GATE-20 | 101st item in a section | - | blocked | blocked | D |

## Creem: checkout

Test cards only. After every step check the plan shown in the app and the subscription row.

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| PAY-01 | Buy Basic | Window closes, plan is Basic, receipt arrives | M D | A |
| PAY-02 | Buy Premium | Premium; inclusive collective usable | M D | A |
| PAY-03 | Declined, no funds, wrong CVC, expired card | Message in the form; plan unchanged | M | A |
| PAY-04 | Retry after a decline | Succeeds, one subscription | M | A |
| PAY-05 | Close the window without paying | Nothing changes | M D | A |
| PAY-06 | Close or reload while processing | Plan applied afterwards | M | A |
| PAY-07 | Second personal plan while one runs | Refused (409) | M D | A |
| PAY-08 | Checkout cannot be created / server unreachable | Translated message, no hang | M | A |
| PAY-09 | Apple Pay link, 3-D Secure, Google Pay | Payment completes, app updates | M | H |

## Creem: managing

| ID | Case | Expected | On | How |
|---|---|---|---|---|
| PAY-10 | Open the Creem portal | Right customer, plan and invoices | M D | A |
| PAY-11 | Change card in the portal | Accepted | M | A |
| PAY-12 | Cancel in the portal | Epitek shows the cancellation | M | A |
| PAY-13 | Portal without any purchase | Clear message, no error page | M D | A |
| PAY-14 | Cancel in the app | Runs to period end; shown as cancelled | M D | A |
| PAY-15 | Resume | Active again | M D | A |
| PAY-16 | Basic to Premium | Same subscription, pro-rated charge | M D | A |
| PAY-17 | Plan ends (Premium or Basic to Free) | Non-starter documents read-only; inclusive collective frozen | M D | S |
| PAY-18 | Premium to Basic | Personal documents open; inclusive collective frozen; paid collectives: open question 3 | M | S |
| PAY-19 | Back to Premium | Unlocked and unfrozen; paid collectives stay frozen | M | A |
| PAY-20 | Payment failed | Grace banner | M D | S |
| PAY-21 | Renewal event | Plan stays; frozen collective of a non-Premium owner stays frozen (known bug) | M | S |
| PAY-22 | Webhook without or with wrong signature | 401, nothing changes | - | A |
| PAY-23 | Cancel, resume, change or portal for another user's subscription ID | Refused | - | A |
| PAY-24 | Trial reminders at 7, 3, 1, 0 days | **Left out** (cron job) | - | S |
| PAY-25 | Trial expires | Free; documents locked | M D | S |
| PAY-26 | *live*: pricing page and checkout open | Prices match the app; stop before paying | M D | H |
