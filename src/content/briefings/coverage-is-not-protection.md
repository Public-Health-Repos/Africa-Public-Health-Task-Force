---
title: "Coverage is not protection"
summary: "Measures that count what was delivered can hide whether it still works. A short note on effective coverage, with a model you can run yourself."
date: 2026-12-03
updated: 2026-12-23
type: Methods note
authors: [moses-chisunka]
scope: Africa-wide
tags: [malaria, indicators, modelling]
---
Public health runs on coverage figures. The share of households with a bed net. The share of children with a first dose of measles vaccine. The share of the population with a basic water source. They are easy to collect, easy to compare and easy to report upwards.

They also share a weakness. Each one counts whether something was *delivered*, and stays silent on whether it still *works*.

## The gap between the two

Take insecticide-treated nets. A survey asks whether the household owns a net and whether anyone slept under it last night. A net with holes large enough for a mosquito to pass through, or one whose insecticide has worn off, still counts. The coverage figure stays high while the protection drains away underneath it.

**A torn net is still better than no net. Keep sleeping under it until you get a new one.** That is also [WHO's advice](https://www.who.int/publications/i/item/guidelines-for-malaria). The point here is about what surveys count, not about throwing nets away.

Epidemiologists call the corrected quantity **effective coverage**. It is the share of people who need an intervention, receive it, *and* get the benefit it was meant to deliver. For nets, a simple version is usage multiplied by the share of nets that are still intact.

The same logic applies well beyond malaria. A vaccine dose that sat outside the cold chain. A water point that is improved on paper and dry in the hot season. A surveillance form that was submitted with the date of onset left blank. In each case the coverage indicator is satisfied and the purpose is not.

## See what it does to transmission

We built a small model to make the consequence visible. [How many bed nets still protect](/models/malaria-effective-coverage/) takes the classical Ross-Macdonald description of malaria and lets you set net usage and net condition separately.

Hold usage at 80% and reduce the share of intact nets. Nothing changes in the coverage figure a programme would report. In the model, the reproduction number can climb back above one, and prevalence that should have been falling settles at a stubborn plateau.

The model is deliberately simple and its numbers are illustrative. The direction of the result is the point.

## What this means for monitoring

- **Measure condition, not just presence.** A net survey should record holes. A cold-chain audit should record temperature excursions. A line-list review should record completeness.
- **Report the pair.** Publish coverage and effective coverage side by side, so the gap between them becomes a number someone is responsible for.
- **Treat a flat trend with high coverage as a question.** When burden stops falling while coverage looks excellent, quality is the first place to look.

This is the kind of question the task force exists to ask: not only *did the intervention arrive*, but *is it still doing its job*.

*Corrected on 23 December 2026. An earlier version explained that surveys count torn nets, and did not say that a torn net is still better than no net. It does now.*
