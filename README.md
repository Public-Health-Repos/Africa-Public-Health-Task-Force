# Africa Public Health Task Force

**So the next pandemic finds Africa ready.**

The code behind the website of the Africa Public Health Task Force: open health data for 54 African countries, disease models anyone can run in a browser, and guides to reading them. The task force is independent and voluntary. It was founded in Zambia in December 2026 and is still recruiting its founding team.

**The site:** https://public-health-repos.github.io/Africa-Public-Health-Task-Force/

## What is on it

| In the menu | What a reader can do there |
|---|---|
| **Data** | Open a profile and a two-page brief for any country, explore every health measure on a map, a ranking and a chart, set any two measures side by side, draw a guess before the answer appears, see which international targets each country has met, and download every table. |
| **Outbreaks** | Read what WHO has reported about African countries, grouped into events; play two years of notices on a map; follow the growth of a large outbreak from WHO's own totals; see what is next door to a country, and where heavy rain may bring trouble. |
| **Models** | Watch one case of measles spread through a school with a country's own vaccine coverage, play 100 possible roads to 2030, and change the settings of simple outbreak models. |
| **Learn** | Look up a word, read how each number is worked out and what it assumes, and find what the site cannot tell you. |
| **About us** | Meet the people, join, ask for help, or report a mistake. |

A page that was opened once can be read again without a connection. Where a phone or computer has a voice, it can read the main points of a page aloud.

Every tool states its assumptions beside the result. The methods, their formulas and their tests are on the page "How we work it out". Every mistake we have found is listed on the page "Corrections".

## How a number reaches a page

1. Twice a day, the tests run. If one fails, nothing is published.
2. `scripts/fetch-data.mjs` reads the open sources: the World Health Organization, the World Bank, the Demographic and Health Surveys and Open-Meteo.
3. Each new copy is checked before it replaces the last one. If a source is down or sends something broken, the last good copy stays, with its true date.
4. `npm run test:today` warns about wording or data that a person should look at. New projections are saved once, on the day they first appear, and never changed.
5. The pages are built from the saved copies, and `scripts/check-site.mjs` reads every finished page and download. Then `scripts/press-buttons.mjs` opens the site in a browser and uses every tool once. A serious fault stops the publishing, and the last good version stays online.

All of this is in `.github/workflows/deploy.yml`. There is no server and no database.

## Run it

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run data
```

```bash
npm run build
```

`npm run data` fetches fresh copies of the data. `npm run check:site` reads the finished pages after a build.

## Where things are

```
scripts/                   fetching, checking and reviewing the data; reading the finished pages
src/data/generated/        saved copies of the data, written by the scripts and never by hand
src/data/corrections.ts    the public list of mistakes
src/lib/                   the methods and the words that go with them, each with tests in tests/
src/lib/methods.ts         every method: what it does, what it assumes, where it comes from
src/lib/limits.ts          what each page cannot tell a reader
src/models/                the Model Lab
src/content/               briefings, people, seats, software and library items (Markdown)
src/pages/                 one file for each page
src/site.ts                the name of every page, the menu, contact settings
public/admin/              editor for admins
public/members/            editor for members
```

## Guides

- [Publishing](docs/PUBLISHING.md): how to write, upload, correct and add to the site.
- [Member accounts](docs/MEMBERS.md): what a member can change, and how that is enforced.
- [Private data](docs/PRIVATE-DATA.md): what may go in the private repository, and what must never go in either.
- [Concept](docs/CONCEPT.md): the idea the site was built on.

## Licence

**The code is not open source.** It is public so that anyone can read it and check our work, but all rights are reserved. You may not copy, reuse, run, modify or redistribute any part of the code or the site's design without written permission from the founder. See [LICENSE](LICENSE) for the full terms and how to ask.

Published text, charts and templates: CC BY 4.0, reusable with credit. The figures in the data files stay under the terms of WHO, the World Bank and Open-Meteo, which the site states beside each file. Software and fonts made by others keep their own licences, listed on the site under "Our rules".
