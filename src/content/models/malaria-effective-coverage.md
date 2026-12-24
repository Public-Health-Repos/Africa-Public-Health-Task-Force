---
title: "How many bed nets still protect"
summary: "A malaria model that compares the bed nets a survey counts with the nets that still stop mosquitoes."
engine: malaria-nets
disease: Malaria
status: On trial
version: "0.2"
updated: 2026-12-24
authors: [moses-chisunka]
question: "What happens to malaria when most people sleep under a net but half the nets are torn?"
assumptions:
  - "The model counts a torn net as no net. Real torn nets still give some protection: keep using a torn net until it is replaced."
  - "One group of people and one group of mosquitoes meet evenly. This is the classical Ross-Macdonald model."
  - "Nets stop a share of the bites, and their insecticide kills some mosquitoes. Both effects grow with the number of people under an intact net."
  - "Three values are fixed. An infectious bite infects a person 3 times in 10. The parasite needs 10 days inside the mosquito. A bite on an infected person infects the mosquito 3 times in 10."
  - "At the start, malaria is as common as it would be with no nets at all."
limitations:
  - "Counting torn nets as no nets is the worst case, on purpose. If torn nets still protect a little, the model’s result lies between the two solid lines."
  - "Nets do far more in this model than in real trials. There, treated nets cut the share of people with parasites by about 17%."
  - "People do not become partly immune, and ages and seasons are left out. So where malaria is common, the model shows too many people with parasites."
  - "Where and when mosquitoes bite is one number here. In life some bite outdoors or early in the evening, when a net cannot help."
  - "The settings are examples. They are not fitted to a real place."
order: 3
---
Health programmes usually count nets. They ask what share of homes own one, or what share of people slept under one last night. But a net protects well only while it is whole and its insecticide still works.

This model keeps the two apart.

### Try it

Leave *People sleeping under a net* at 80% and move *Nets still intact* from 95% down to 50%. A survey would still report 80%. In the model, one infection first leads to 0.35 others, and then to 1.32. Above 1, malaria stays. After three years 19 in 100 people carry the parasite, instead of fewer than 1 in 100.

So a programme needs both numbers: how many people sleep under a net, and **how many of the nets are still whole**.

### Where the fixed values come from

A [review of malaria models](https://doi.org/10.1186/1475-2875-10-202) (Mandal, Sarkar and Sinha, 2011) lists the values that others have used. For the bite that infects a person it gives 2 to 5 times in 10. For the time inside the mosquito it gives 5 to 15 days. For the bite that infects the mosquito it gives 5 times in 10. We use 3 in 10, which is our own choice. With 5 in 10, 41 in 100 people would carry the parasite after three years, not 19.

What nets did in trials: [Pryce and others, 2018](https://doi.org/10.1002/14651858.CD000363.pub3).

*Updated on 24 December 2026. The three fixed values are now named. The model speaks of people who carry the parasite, and no longer of infectious people. An assumption says that a torn net still gives some protection.*
