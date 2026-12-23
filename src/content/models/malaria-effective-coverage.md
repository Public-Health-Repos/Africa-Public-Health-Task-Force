---
title: "Coverage is not protection"
summary: "A Ross-Macdonald malaria model comparing the bed-net coverage a survey reports with the coverage that still stops mosquitoes."
engine: malaria-nets
disease: Malaria
status: On trial
version: "0.1"
updated: 2026-12-23
authors: [moses-chisunka]
question: "What happens to malaria when most households own a net but half the nets are torn?"
assumptions:
  - "Classical Ross-Macdonald transmission between one human and one mosquito population."
  - "Nets reduce biting in proportion to coverage and to the share of bites they can block."
  - "Nets add mosquito mortality in proportion to coverage (the insecticide effect)."
  - "To keep the model simple, a damaged net counts as giving no protection, so effective coverage is usage multiplied by the share of nets intact. Real damaged nets still give some: keep using a torn net until it is replaced."
  - "The simulation starts from the equilibrium with no nets."
limitations:
  - "No acquired immunity, age structure, seasonality or superinfection, so prevalence is overstated at high transmission."
  - "Real damaged nets keep some protection, especially if insecticide remains; treating them as useless is a deliberate worst case."
  - "Mosquito behaviour (outdoor and early-evening biting) is reduced to one number."
  - "Parameters are illustrative, not fitted to any setting."
order: 3
---
Programmes usually track nets by coverage: the share of households that own one, or the share of people who slept under one last night. But a net protects only if it is physically intact and, ideally, still carrying insecticide.

This model separates the two. Hold usage at 80% and move *Nets still intact* from 95% down to 50%. On paper nothing has changed. In the model, the reproduction number can cross back above 1 and prevalence stops falling. The point for monitoring is practical: **measure net condition, not just net presence.**

*Updated on 23 December 2026. An assumption now says that a torn net still gives some protection: keep using it until it is replaced.*
