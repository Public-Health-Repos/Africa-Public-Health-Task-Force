# Private data and the public website

The task force keeps working data in a second, private repository,
`APHTF-PRIVATE-REPO`. The public website can show figures from it, with one rule:

> **Anything the website shows is public.** The website never reads the private
> repository while a visitor is on the page. Each time the site is rebuilt (at least twice a day),
> it copies the files in the private repository's `published/` folder and nothing else.

So the private repository has two kinds of folder:

| Folder | Who sees it | What goes there |
|---|---|---|
| `published/` | The whole world, after the next rebuild | Aggregated, approved figures as `.json` files |
| everything else | Only people you invite to the repository | Drafts, working data, unpublished analysis, partner documents |

## What must never go in either repository

GitHub is not a suitable home for records about identifiable people. Do not store
names, phone numbers, addresses, national ID or patient numbers, exact dates of
birth, or line lists that could identify a patient. Keep those in a system built
for health records, and bring only counts and rates here.

## Publishing a figure

1. Put a `.json` file in `published/`, for example `published/cholera-weekly.json`.
2. Check it holds only totals, rates or other aggregates, and that small counts
   (fewer than 5 in a district) are grouped or hidden.
3. Commit. The figure reaches the website at the next rebuild, or sooner if
   someone runs the "Refresh data and deploy" workflow by hand.

A page reads it with:

```ts
import { published } from '../lib/privateData';
const cholera = published<{ week: string; cases: number }[]>('cholera-weekly');
```

If the file is missing, `published()` returns `undefined` and the page should leave
the figure out.

## Connecting the two repositories (once)

1. Create the private repository `APHTF-PRIVATE-REPO` with a `published/` folder.
2. On GitHub: Settings (your account) → Developer settings → Personal access tokens
   → Fine-grained tokens → Generate new token, with the account that owns
   `APHTF-PRIVATE-REPO` as the resource owner. Give it access to **only**
   `APHTF-PRIVATE-REPO`, with **Contents: Read-only**.
3. In the public repository: Settings → Environments → `publish` (it appears by itself
   after the first run; otherwise New environment) → Add environment secret, named
   `PRIVATE_DATA_TOKEN`, with the token as its value. Under "Deployment branches and
   tags" of the same page, allow only `main`.
   Do not save it under Settings → Secrets and variables → Actions. Anyone with the
   Write role can read a secret kept there from a workflow on a branch of their own.

Until the secret exists the website builds exactly as before.
