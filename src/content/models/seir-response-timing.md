---
title: "When the response starts"
summary: "An SEIR outbreak model. It shows what a late start costs, and what a stronger response or a vaccine can still prevent."
engine: seir
disease: Infections that pass from person to person
status: On trial
version: "0.3"
updated: 2026-12-23
authors: [moses-chisunka]
question: "How many infections and deaths does an earlier response prevent?"
assumptions:
  - "Everyone meets everyone else equally often. Homes, ages and districts are left out, and in life they can slow an outbreak."
  - "The response starts in full on one day, and stays just as strong until the end of the year."
  - "The vaccine protects fully and at once. It goes only to people who can still catch the disease."
  - "People who recover cannot catch it again within the year."
  - "Nobody is born, moves in or out, or dies of another cause during the year."
limitations:
  - "In life a few people often cause most of the spread, and people change what they do once they hear of an outbreak. The model has neither."
  - "The same settings always give the same result. So the curve cannot show that a small outbreak may die out by chance."
  - "Spread in clinics and at burials is left out. It matters for diseases such as Ebola."
  - "The settings are examples. They are not fitted to a real outbreak."
order: 1
---
The model sorts people into four groups. They are **S**usceptible (they can still catch the disease), **E**xposed (infected, but not yet able to pass it on), **I**nfectious or **R**ecovered. The four letters give the model its name. Each day it moves people from one group to the next.

Early in an outbreak, each group of cases is larger than the one before. So each week of waiting costs more than the last.

### Try it

Choose *Early: day 14* and press *Keep this run*. Then choose *Day 40*. The first run ends with about 1,800 people infected, the second with about 20,900. That is after one year. Neither outbreak is over by then.

Now choose *Early but weak*, and move the start from day 14 to day 60. Almost nothing changes: about 356,000 people are infected, then about 358,000. A weak response slows the outbreak, but most people are still infected. From day 14 to day 60 the start matters little. On day 120 it is too late: about 436,000 people are infected, and the peak is no lower.

### How to read it

The dashed line is the outbreak with no response. The solid line is the outbreak with the response you chose. The gap between them is what the response prevents.

*Show the doubt* runs the model 200 times. Each run draws its inputs at random from stated ranges. On any day, 9 runs in 10 lie inside the shaded band.

*Updated on 23 December 2026. The sliders and the ready-made settings have plainer names. A new picture shows every start day and strength at once.*
