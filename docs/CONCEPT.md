# Concept: a readiness engine, not a portfolio

*The founding design note, written in December 2026. The [README](../README.md) lists what is on the site today, and the page "What is new" shows what has changed.*

## The idea in one paragraph

The brief was a website with a blog, uploads, live dashboards, disease trends and experimental models, that showcases the work and onboards a team. The stronger idea is to organise all of that around the job the task force exists to do. A health system facing a threat needs four things in order: to **detect** it, **understand** it, be **advised** on it, and have the **tools** to act. The site is built as that pipeline. Each section is a working instrument that produces something useful on its own, and together they are the evidence that the task force can do what it says.

A portfolio says "look at what we have done". This says "here is what we are watching today, here is how we think, and here is how to bring us in".

## The four instruments

| Step | Section | What makes it more than a page |
|---|---|---|
| Detect | **Watch**, the surveillance desk | Refreshes itself twice a day from open sources. Outbreak signals, disease trends, IHR readiness scores, rainfall, and a profile for each of 54 countries. Every chart shows its source and retrieval date and offers its data as CSV. |
| Understand | **Model Lab** | Models run in the reader's browser. Each answers one practical containment question, lists its assumptions and what it leaves out, carries a review status, and can be shared as a link to an exact scenario. |
| Advise | **Briefings** and **Advisory** | Signed writing that shows who has reviewed it, and a clear front door for ministries and partners with a defined engagement process. |
| Build | **Software** | Products shown with an honest stage (Concept, Prototype, Pilot, In use), starting with EpiSphere. |

Around them: **Task Force** (working groups, members, open seats), **Join** (onboarding), **Library** (files and media), **Standards** (how we earn trust) and **Roadmap**.

## Design decisions and why

**1. Credibility comes first, so honesty is designed in.**
A new organisation advising on outbreaks has to be trusted before it is known. So the site never pretends: it says it is at founding stage, shows open seats where a fake team page would go, stamps every model *On trial*, separates modelled estimates from reported counts, flags that IHR scores are self-assessed, and explains what the outbreak feed cannot see. The Standards page turns this into commitments.

**2. Live without a server.**
Dashboards update through a scheduled job that fetches open data, saves a snapshot and rebuilds the site. There is no database or backend to pay for, secure or keep alive, and if a source goes down the last good snapshot stays up with its true date. Running cost is zero, which matters for a volunteer organisation.

**3. Built for the reader's bandwidth.**
Many readers are health workers on mobile data. Pages are pre-built, charts and maps are drawn before they reach the phone, fonts are self-hosted, and core content works without JavaScript.

**4. Publishing that leaves an audit trail.**
Members write in a browser editor. Every post, upload and correction is a dated, reversible change in a public history. For an organisation that asks to be trusted on evidence, the publishing system itself is evidence.

**5. Onboarding is part of the product.**
Six working groups mirror the disciplines an outbreak needs. Open seats are published as specific roles with a time commitment, and the first step for a new member is a small credited contribution.

**6. Climate is treated as a lead indicator.**
Rainfall sits beside disease data, and the cholera model includes a flood. This reflects where the task force wants to specialise: climate-informed early warning.

## What is real today, and what is not yet

Real: data from WHO, the World Bank, household surveys and Open-Meteo that refresh twice a day; a profile and a printed brief for each of 54 countries; models and simulations anyone can run; a public list of methods, limits and mistakes; the publishing system; three briefings; one software prototype; templates in the library.

Not yet: current cholera and mpox case counts (not published as open machine-readable data, so they need partnerships), rainfall compared with the usual season, models checked by anyone outside the task force, a full team, a mailbox of our own, translations. These are listed on the Roadmap.

## Growth path

1. **A living platform** (this build).
2. **A working team:** fill the seats, publish a regular signals reading, review the models.
3. **In the field:** first advisory engagements, EpiSphere pilot, training.
4. **A continental bench:** members in every African Union region and standing agreements with ministries and public health institutes.

When the task force needs member logins, private partner data or submitted line lists, a backend can be added behind the same site. Starting without one keeps the first year cheap and focused.
