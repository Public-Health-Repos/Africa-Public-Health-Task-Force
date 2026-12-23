---
title: "When the response starts"
summary: "An SEIR outbreak model that shows what a two-week delay costs, and what vaccination pace or contact reduction buys back."
engine: seir
disease: Respiratory and directly transmitted infections
status: On trial
version: "0.2"
updated: 2026-12-23
authors: [moses-chisunka]
question: "How many infections and deaths does an earlier response prevent?"
assumptions:
  - "Everyone mixes evenly; there are no age groups, households or districts."
  - "The population is closed: no births, deaths from other causes, or travel."
  - "Recovery gives lasting immunity for the length of the simulation."
  - "The response switches on fully on a single day and stays on."
  - "Vaccination is all-or-nothing and protects immediately."
limitations:
  - "Real outbreaks are driven by superspreading, clustering and behaviour change, none of which are represented."
  - "The model is deterministic, so it cannot show the chance that a small outbreak dies out on its own."
  - "Parameters are illustrative, not fitted to data."
order: 1
---
The SEIR model divides a population into people who are **S**usceptible, **E**xposed (infected but not yet infectious), **I**nfectious and **R**ecovered. It is the workhorse of outbreak modelling because it captures the one thing that matters most early on: growth is exponential, so time lost at the start is expensive.

Use the sliders to move the day the response begins. Then try the *Early response* and *Late response* scenarios and compare the infections averted. Starting early helps most when the response is strong enough to bring R close to 1 or below. A weak response that starts early only delays the same outbreak.

Try it: set *Reduction in transmission* to 30% with no vaccine, and move the start from day 14 to day 60. Almost nothing changes. Now set it to 60% and do the same.

### How to read it

The dashed line is the outbreak with no response. The solid line is the outbreak with the response you chose. The gap between them is what the response prevents.
