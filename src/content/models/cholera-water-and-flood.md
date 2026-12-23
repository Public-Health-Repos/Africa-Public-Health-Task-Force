---
title: "Cholera, water and a flood"
summary: "A cholera model with two ways to catch it: from people and through water. Add a flood, then try safer water and a vaccine, early or late."
engine: cholera
disease: Cholera
status: On trial
version: "0.2"
updated: 2026-12-23
authors: [moses-chisunka]
question: "Does it matter whether safer water and vaccines arrive before a flood or after it?"
assumptions:
  - "It counts everyone who is infected. Many of them have no symptoms, so clinics would see fewer people than this."
  - "People catch cholera in two ways: from an infected person, or through water. The idea is that of the SIWR model of Tien and Earn (2010)."
  - "All the water is one source. Infected people contaminate it, and the germs in it die off at a steady rate."
  - "A flood multiplies spread through water for 30 days."
  - "Chlorine, safe water points and toilets cut spread through water by the share you set, from the day the response starts."
  - "The vaccine goes to everyone alike, including people already infected. Protection builds up over the 14 days of the campaign, and then lasts all year."
  - "In the people it protects, the vaccine stops infection and spread, not only illness. The trials counted only people who became ill, so the model may show too much benefit."
limitations:
  - "One source of water stands in for all wells, rivers, water sellers and homes."
  - "All infected people pass on the same number of germs. In life, people who are ill pass on far more than people without symptoms."
  - "Nobody loses protection during the year, whether it came from infection or from the vaccine."
  - "The flood is a simple multiplier. It is not a model of rain or rivers."
  - "The settings are examples. They are not fitted to a real outbreak."
order: 2
---
Cholera spreads in two ways at once. One is fast: from person to person, and through food in the home. The other is slower: through water that infected people have contaminated. The second way helps to explain why outbreaks can surge after a flood, and why they can last for months.

This model keeps both ways and adds a flood.

### Try it

Choose *Flood on day 40*, then *Water and vaccine*. That response starts on day 60, when the flood has already come. About 71,800 people are infected in the year.

Now choose *The same, from day 20*. The same measures, started before the flood, leave about 3,600 people infected.

An earlier start helps without a flood too: about 1,410 people instead of 29,500. The flood adds about 2,190 people when the response starts on day 20, and about 42,300 when it starts on day 60.

This is the simplest version of an idea we care about. If rain and river levels gave health teams a warning, they could act in the weeks before the water comes. We call this **climate-informed surveillance**, and there is more on our [climate and health](/climate/) page.

### Sources

- The two ways of spread: [Tien and Earn, 2010](https://doi.org/10.1007/s11538-010-9507-6).
- People without symptoms, and how much less they spread: [Nelson and others, 2009](https://doi.org/10.1038/nrmicro2204).
- How well the oral vaccine protects: [Bi and others, 2017](https://doi.org/10.1016/S1473-3099(17)30359-6).

*Updated on 23 December 2026. The old version called every infection a case, and it made a vaccine given late look better than it is. [What we corrected](/corrections/).*
