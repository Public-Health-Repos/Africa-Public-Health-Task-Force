# Publishing guide for members

Everything on the site is a file in this repository. You can publish from your browser without installing anything.

## The browser editor

1. Go to `/admin/` on the live site.
2. Sign in with GitHub. You need a GitHub account that has been added to this repository as a collaborator. If the sign-in button is not yet connected, choose **Sign in using access token** and paste a GitHub personal access token with access to this repository (choose **Public-Health-Repos** as the resource owner when you create it).
3. Pick a collection on the left and create or edit an entry.
4. Save. Your change is committed, and the site rebuilds and goes live in a few minutes.

| Collection | Use it for |
|---|---|
| **Briefings** | Blog posts: situation analyses, methods notes, policy briefs, field notes, announcements. Add a cover image, a video link and files to download. |
| **Library** | Standalone files and media: reports, datasets, slide decks, images, videos, templates. |
| **Members** | Your profile on the Task Force page. |
| **Open seats** | Roles we are recruiting for. Untick "Still open" when a seat is filled. |
| **Software** | Product pages and their stage (Concept, Prototype, Pilot, In use). |
| **Model Lab pages** | The explanation, assumptions and limitations beside each model. |

## Images, files and video

- **Images and documents** upload straight from the editor into `public/uploads/`. Keep files under about 25 MB, and compress photos before uploading: many of our readers are on mobile data.
- **Video.** Upload long recordings to YouTube or Vimeo and paste the link into the *Video link* field; the site embeds a privacy-friendly player. Short clips (under 25 MB) can be uploaded as `.mp4` files.
- **Never upload patient-identifiable information**, including photos of patients, registers or line lists with names.

## How we sound

We write like a careful colleague who has checked the numbers: clear, calm and honest about what we do not know.

| We are | But not |
|---|---|
| Rigorous | Academic or full of jargon |
| Urgent | Alarmist |
| Confident | Boastful: show the evidence instead |
| Warm | Sentimental or pitying |
| Plain-spoken | Simplistic |
| African-led | Parochial: built here, for anyone |

- **Health workers and communities are the heroes.** We are the people who hand them better tools. Never write as if we are rescuing anyone.
- **Lead with what a reader can do.** "Call these three units" beats "Our innovative platform leverages data".
- **Prove, do not praise.** Link the evidence; leave out words like *innovative*, *revolutionary*, *game-changing*, *cutting-edge*, *empower* and *passionate*.
- **Say what is not yet known.** If something was tested only on simulated data, say so in the same sentence.
- **Show people with dignity.** Real photos only, taken with consent; never a patient, never staged suffering.

Our lines, for reuse: *So the next pandemic finds Africa ready.* · *See the outbreak sooner. Act the same week.* · *The data are not missing. The time to read them is.* · *Tested in public before we ask anyone to trust it.*

## Before you publish a briefing

- Tick **Draft** while you are still writing.
- Ask a member from a different discipline to review, and add them under **Reviewers who are members**. Reviewers from outside the task force go under **Reviewers outside the task force**, with their organisation. Add the **Date of review**.

### How the review status is worked out

Nobody types "reviewed". The site reads the authors and reviewers, looks up each member's working group, and shows one of four statuses (logic in `src/lib/review.ts`, explained to readers at `/standards/#review`):

| Status | When |
| --- | --- |
| Independent review | At least one reviewer from outside the task force, named with their organisation |
| Second-discipline review | A member reviewer whose working group none of the authors belong to |
| Same-discipline review | Member reviewers only, all sharing a working group with an author |
| Not yet reviewed | No reviewer |

The build stops if a reviewer is not a member, or is also an author. If the piece's **Last updated** date is after the **Date of review**, the page says it has changed since review. Models and breakthroughs use the same fields.
- Every number needs a source. Say whether it is a reported count or a modelled estimate.
- Write for a busy district health officer: the answer first, then the evidence.
- Link to other pages on the site with root-relative links such as `/models/` or `/watch/readiness/`.

## Adding a page

1. Add its line to a group in `src/site.ts`. The menu, the row of tabs under the header, the trail of links, the footer and search take its name from there. While you are still building it, put its address in `soon` in the same file, and nothing will point to it.
2. Say what it cannot tell a reader: one entry in `LIMITS` in `src/lib/limits.ts`.
3. If it works something out, describe the method in `src/lib/methods.ts`: what it does, what it assumes, where it comes from. The `Assumptions` control beside the result reads it from there, and so does `/methods/`.
4. Put anything that calculates in a file under `src/lib/` that reads no data, and test it in `tests/`.
5. Add it to `src/data/launches.ts`, so that it appears on `/new/`.
6. If it needs the reader's country, use `mine()` and `keepMine()` from `src/scripts/mine.ts`. The site may keep only three things on a reader's device: copies of the pages they opened (`public/sw.js`), the country, and light or dark, and `/standards/` says so.

## Adding a health measure

Add one line to the `INDICATORS` list in `scripts/lib/catalogue.mjs` with the WHO Global Health Observatory code, then run `npm run data`. The measure becomes available to pages and as a CSV download at `/data/<key>.csv`. List its key under a topic in `src/lib/topics.ts`, and give its range a level in `src/lib/levels.ts` with the page where WHO states it.

Then read WHO's own page about the measure and ask what our name for it leaves out. Is it adjusted for age? Is it a chance that takes something as given? Is it an average over years, a sum of reports and estimates, or a count of women only? Whatever a reader needs to know goes into `src/lib/conditions.ts`, once, and into the note of the measure in `src/lib/dictionary.ts`. If WHO does not say which way is better, put it under `NOT_RATED`.

## A figure, its sign and its words

We may shorten a figure on a page. We may never change what it says.

- **Every figure is kept to the last digit**, and the files for download hold it that way. A page rounds it once, when it shows it (`src/lib/figures.ts`). Never round a figure that has been rounded before.
- **A limit belongs to one figure.** WHO writes "<0.1" beside one figure and a plain 0.1 beside the next. The sign is read row by row, travels with its figure (`src/lib/atmost.ts`), and is never worked out from the number.
- **WHO's own remarks stay.** When WHO asks for caution, its words stand beside the figure, and the figure gets no place in a list (`src/lib/projected.ts`).
- **What we work out ourselves is called ours**, on the page and in the file, such as the total of doctors, nurses and midwives or the readiness score of one area.
- **What we changed is written in one place**, `src/lib/changed.ts`. When you leave something out or add a column, say it there. The page and every file take it from there.

## Adding a model

1. Write a `ModelDef` in `src/models/registry.ts`. It holds the settings a reader can change, a few ready-made scenarios, the equations, how sure we are of each setting (`doubt`, for “Show the doubt”), and a `run()` function. `run()` gives back one sentence with the result, a chart and the main figures.
2. Register it in the `models` object.
3. Add a Markdown page in `src/content/models/` whose `engine` matches the model's key, with its assumptions and limitations.

Every model carries the stamp **On trial** until a body outside the task force has tested it and is named on the page (`status` and `confirmedBy` in its Markdown file). Its review status is worked out from its reviewers, as for a briefing.

## Corrections

Every mistake that reached readers goes on the public list at `/corrections/`. Fix the page first, then add an entry at the top of `src/data/corrections.ts`:

- what was wrong, in words a reader of that page would recognise, and who could have seen it;
- from when to when it was online;
- how it was found, and what now stops it from happening again.

Never delete an entry. Say it plainly, also when it is embarrassing: the list is one of the reasons to trust the rest.

## Members, publications and dates

- Members edit only their own profile, projects, publications and notes at `/members/`. See [MEMBERS.md](MEMBERS.md).
- Publications (papers, preprints, theses, posters, talks) go in the Publications collection and appear on `/research/` and on each listed member's profile.
- Research programmes are edited by admins in the Research programmes collection. Update the "Last updated" date whenever the text changes.
- Every chart and table prints the years its data cover, when the source last changed it and when the site retrieved it. These come from the data itself; nothing needs to be typed. `/data/` says the same beside every file.

## Saying where a briefing applies

Every briefing and member note carries three fields that place it on the country atlas:

- **Where does this apply?** Choose *Africa-wide* or *Country-specific*.
- **Countries.** Required when the piece is country-specific. It then appears on each of those countries in the atlas, on the country profile, and under the "About" filter on the briefings page.
- **Provinces, regions or counties.** Optional. Write the names as the atlas shows them (for example `Copperbelt`). A name the atlas recognises becomes a link that opens the map on that area; any other name is shown as a plain label.

In a Markdown file the same fields look like this:

```yaml
scope: Country-specific
countries: [ZMB]
areas: [Copperbelt, Lusaka]
```

## The country atlas and its data

- Boundaries come from Natural Earth and are rebuilt by hand with `node scripts/build-geo.mjs <path to the Natural Earth admin-1 file>`. Where Natural Earth is behind a reform, the `NEWER` table at the top of that script swaps in a newer file from geoBoundaries (Kenya, Ghana, DR Congo, Uganda and others). To move another country to newer boundaries, add it to that table, rebuild, then run `npm run data` so the surveys are matched to the new areas.
- Known gaps in the boundaries are written down in `BOUNDARY_NOTES` in `src/lib/limits.ts` and shown on the country panel and on `/limitations/`. When you fix a gap, remove its note.
- Population figures come from the World Bank; province-level figures come from Demographic and Health Surveys. Both refresh with `npm run data`.
- The sentences under "In plain words" and the "out of every 100" pictures are generated from those figures in `src/lib/story.ts`. Change the wording there, never by hand on a page.

## Limitations

Every map, chart and tool shows what it cannot tell you, beside the visual. The wording lives in one file, `src/lib/limits.ts`:

- `LIMITS` holds the limits of each feature. The same text appears on the page and on `/limitations/`.
- `countryLimits()` builds the list for one country from the data itself: how old its newest survey is, how many survey regions do not match the map, where its boundaries came from.

Keep a limit only if a reader could act on it. Write it in plain words.

## The source review

`npm run review` checks the saved copies of our sources and writes what it finds to `src/data/generated/review.json`, which the `/sources/` page reads. It reports; it never changes a figure.

- The site refreshes twice a day, scheduled for 22:07 and 10:47 UTC (00:07 and 12:47 in Zambia). GitHub often starts scheduled runs hours late, which is why there are two. The full review runs with the midnight refresh only. It compares our figures with the World Bank and looks for new surveys and newer boundary files. Run it by hand with `npm run review -- --full`, or from the Actions tab: run the workflow and tick "Run the full source review now". A build started by a push runs a quick review only and keeps the last full findings.
- The result is written to one standing issue called "Source review". It is open while there is a flag and closed when there is none. An email goes out when something new is wrong, also when it takes the place of an older case, and once more when all is well again. It does not come every day.
- The emails go to the account named in the repository variable `ALARM_TO` (Settings, Secrets and variables, Actions, Variables). Without that variable they go to `moseschisunka`. The account must be a collaborator, or GitHub cannot assign the issue to it.

There are three levels. A **flag** means a person should look. A **note** is a known gap. **Passed** checks are listed so readers can see what was looked at.

When a flag turns out to be a feature of the source rather than an error, add it to `src/data/review-acknowledged.json` with the reason in plain words. It then shows as a note, with your reason beside the figures. Never acknowledge a flag you have not looked into.

When geoBoundaries publishes a newer file for a country, the review says so. Rebuild the boundaries, check the map, then run `npm run review -- --full --accept-boundaries` to record the new files as the baseline.

Scheduled jobs run only from the repository's default branch.

## When new figures are kept back

Every new copy is compared with the one we have before it is used. The rules are in `scripts/lib/gate.mjs`.

- What cannot be right is refused. The old copy stays, with its own date.
- What is unusual waits. It is used when the source has sent it on three different days.
- Some versions wait until a person has looked: when most countries changed at once, when the figures contradict each other, when they are the ones we had, under other countries or other years, or when a warning of WHO or many of its signs such as "<" are gone.
- New outbreak notices are never kept back. One or two that WHO's list no longer has leave ours after three days. When more are gone, ours keeps them until WHO's list has said the same on three days. When many are gone, or when the newest are, a person decides.
- Rain is judged as a whole. A forecast far wetter than the days just measured, or no rain in any city, is not used.

The issue "Source review" says what to do about each version that waits. It shows our figure beside the new one for up to three countries. It links to the source, and to the list of decisions, `src/data/review-acknowledged.json`, opened for typing. It also gives the line to paste there. Nothing has to be done when you are not sure: the last good figures stay.

A survey that is wrong at the source goes into `src/data/surveys-checked.json`, with the reason and `"keep": false`. It is then left out everywhere. With `"keep": true` it stays, although the test of its regions doubts it.

`scripts/lib/drill.mjs` breaks our figures on purpose, in many ways, and the gate must catch every one. It also sends honest changes, which the gate must let through. It runs twice:

- As a test, on a stored copy of our figures (`tests/fixtures/drill.json.gz`). That copy never changes by itself, so a failure means that somebody changed the rules. It stops the publishing.
- On the new figures, after every refresh (`node scripts/run-drill.mjs`). A failure there means that the rules no longer fit today's figures. The site is still published, `/sources/#drill` shows which fault got through, and the issue "The site is not being refreshed" opens. Put the rule right; never loosen the gate to make the message go away.

To add a fault, add one entry to `FAULTS` in that file. Renew the stored copy about once a year, or when a new kind of figure is added: `node scripts/freeze-drill.mjs`.

## When the refresh stops

An issue called "The site is not being refreshed" opens when no source has been read for 36 hours, when one source is more than two days behind, or when the site could not be built, published or saved. It says what happened and what to do. It closes by itself when all is well again.

A damaged file of our own repairs itself. Before anything else, `node scripts/mend-data.mjs` opens every file in `src/data/generated`. One that cannot be read is brought back from its last good version in git, and the run says so.

A push to `main` starts no run when its newest commit carries the words `[skip ci]`, as the nightly data commits do. Take care with "Squash and merge": GitHub puts the messages of all commits of a branch into the new one. If one of them was a data commit, delete the words `[skip ci]` before you confirm, or start "Refresh data and deploy" by hand from the Actions tab.

`.github/workflows/watch.yml` looks once more at 04:23 and 16:23 UTC, in case the refresh itself never starts. If GitHub runs nothing at all, no issue can open. Readers then see a bar at the top of every page after three days.

## What only the owner can do

Nothing in this repository can do these. Each needs an account, a payment or a decision.

- **An alarm outside GitHub.** When GitHub runs nothing at all, nobody here is told. A free monitoring service that expects a sign of life every 36 hours closes that gap.
- **Search engines.** Hand in the sitemap, `https://public-health-repos.github.io/Africa-Public-Health-Task-Force/sitemap-index.xml`, to Google Search Console and Bing Webmaster Tools.
- **The old address.** The site moved to the organisation's account. Links to its first address lead nowhere until that address forwards to the new one, or the site gets a domain of its own.

## The last look at the finished pages

After every refresh, `scripts/save-forecasts.mjs` puts new 2030 projections on the record: one file per goal and day in `src/data/generated/forecasts/`. Never edit or delete one. They are what the site is marked on when WHO publishes later figures ([/methods/#on-record](https://public-health-repos.github.io/Africa-Public-Health-Task-Force/methods/#on-record)). If you change how a projection is made, change `METHOD` in `src/lib/forecast.ts` to the day of the change, and the new projections are saved beside the old ones.

After every build, and before anything goes online, `scripts/check-site.mjs` reads every finished page and every download. The rules and their tests are in `scripts/lib/pagecheck.mjs` and `tests/pagecheck.test.mjs`.

- It **stops the publishing** for things nobody should ever read: a missing number or name printed as text, a private address or key, a download that does not open, a country or menu page that was not made, or so many wrong links that something under all pages must have broken. The last good version stays online, and GitHub sends an email about the failed run.
- It **lists** smaller faults and publishes anyway: one wrong link, a lost picture, "1 countries". They are in the summary of the run and in `/data/page-check.json`.

The tests in `tests/` run before every refresh and stop the publishing if one fails, so they must hold for any data a source could honestly send. A check that a source may break by adding something new belongs in `tests/today/`: it only raises a warning on the run.

After you write or change such a test, run `npm run test:revised`. It copies the project, changes the data the way the sources change them, and runs every test on each copy. A test that fails there would stop the site from being published on some later day. The changed data are made up and never leave the copies.

`npm run test:revised -- 4 1 build` also builds each copy and reads its finished pages. A page that cannot be built stops the publishing just as a failed test does. It takes about a minute for each copy.

Run the last look yourself after `npm run build` with `npm run check:site`. If it stops a version, put the fault right; do not switch the check off.

### Every button is pressed

Then `scripts/press-buttons.mjs` opens the finished site in a browser. It uses every tool once, on a phone and on a laptop, the way a reader does: choose a country, play a forecast, sort a table, fill in a form. It looks for a script that stops, a missing number printed as text, an empty answer, a request that fails, and a page wider than its screen.

- A failure is tried twice more on a fresh page. Only a failure that comes three times out of three **stops the publishing**.
- If no browser can be started, the step says so and the site goes online as usual.
- Nothing is sent. Other sites are blocked, and the forms are only filled in.

Run it yourself after `npm run build` with `npm run check:buttons`. Add `-- --only "rain"` to try one tool. The live site stands in a folder of its own, `/Africa-Public-Health-Task-Force/`, and some faults show only there. Before a large change goes online, build and check it the same way: `SITE_BASE=/Africa-Public-Health-Task-Force npm run build`, then the same `SITE_BASE=…` before `npm run check:buttons`. If you rename the parts of a tool or add a new one, change its steps in the same file.
