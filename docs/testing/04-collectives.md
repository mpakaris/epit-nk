# Level 2: collectives

Owner `info+premium@`, co-workers `info+worker1@` and `info+worker2@`. The included collective has room for one co-worker, so the second needs the S add-on. Run on phone and desktop unless noted.

## Membership

| ID | Case | Expected | How |
|---|---|---|---|
| COL-01 | Buy S add-on: success and failure | Active only after payment; one unpaid at a time | A |
| COL-02 | Invite; accept, decline | Mails arrive on both sides; no membership without accepting | A |
| COL-03 | Invite over the seat limit, yourself, the same address twice | Limit and self refused with a message; twice sends a fresh link | A |
| COL-04 | Invite an address with no account | Can register from the link | A |
| COL-05 | Block, unblock, remove, leave | Access follows at once; mails arrive | A |
| COL-06 | Rename, delete (move documents or delete them) | Result as chosen; members mailed | A |
| COL-07 | Change size up and down | Charge and seats correct | A |
| COL-08 | Free and Basic account as co-worker | Open question 1 | A |

## Roles

| ID | Case | Expected | How |
|---|---|---|---|
| ROL-01 | Contributor sees all collective documents | Read access | A |
| ROL-02 | Contributor creates, edits, deletes, changes status of a document | Refused: screen message and 403 | A |
| ROL-03 | Contributor adds, edits, deletes own entry, diary, photo | Allowed | A |
| ROL-04 | Contributor touches the other co-worker's entry | Refused | A |
| ROL-05 | Owner edits everything | Allowed | A |
| ROL-06 | Contributor invoice with approval | Owner approves (phone) | A |
| ROL-07 | Removed or blocked member calls the API | Refused | A |
| ROL-08 | Contributor opens billing, members, client details of others | Refused or hidden | A |
| ROL-09 | Outsider account uses collective IDs | Refused | A |

## Working together

| ID | Case | Expected | How |
|---|---|---|---|
| TEAM-01 | Switch workspace | Only that workspace's data | A |
| TEAM-02 | Create each document type in the collective | Stays in the collective | A |
| TEAM-03 | Two users edit the same document | No silent loss | A |
| TEAM-04 | Request transfer; accept, reject, revoke | Ownership follows; mails and banners | A |
| TEAM-05 | Transfer of starter or read-only document | Refused | A |
| TEAM-06 | Transfer older than 7 days | **Left out** (cron job) | S |
| TEAM-07 | Clients are never shared with a team (GDPR) | No share option on any client screen; only the owner sees the client | A |
| TEAM-08 | Collective chat | Arrives for members only | A |
| TEAM-09 | Owner loses Premium | Collective frozen, read-only for all; unfreezes correctly | S |
| TEAM-10 | Photo limits | Follow the owner's plan | A |
| TEAM-11 | Co-worker's AI calls | Own plan and quota | A |
| TEAM-12 | Co-worker leaves, is removed or deletes their account | Their lines and photos in the team's documents stay; only their personal workspace goes with the account. The owner gets the "left" mail | A |
| TEAM-13 | Transfer request: mails, and a rejection | Team owner gets a mail; sender gets one on accept, reject, expiry; a rejected document stays editable | A |
| TEAM-14 | Move a project to the team (owner, and a co-worker request) | Pre-check, survey, offer and project land on one card; nothing moves back; a co-worker's client, contact details and mailed addresses stay behind, your own stay | A |
| TEAM-15 | Open a team offer, project and survey from the personal workspace (link or email), phone and desktop, and the print page in a new tab | Each opens; the header names the team; header pop-ups cover the whole page | A |
| TEAM-16 | Hand-over warnings: co-worker transfer pop-up, co-worker creation screens, owner accept | "Cannot be undone" shown to the sender; accept asks for confirmation first | A |
