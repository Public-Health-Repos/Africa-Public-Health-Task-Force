---
title: "A district's season for new health units"
summary: "A health unit with less than two years of reports borrows the shape of the season from the other units in its district. The shape is scaled to the unit's own size."
problem: "A new clinic has no past years to say what is usual in March. So the rainy-season rise looks like an outbreak, or an outbreak looks like the rainy season."
status: On trial
product: { name: "EpiSphere", url: "https://public-health-repos.github.io/EpiSphere/" }
builtOn:
  - { name: "Multivariate surveillance models that borrow strength across units", citation: "Paul M, Held L, Toschke AM (2008). Stat Med 27:6250–6267", url: "https://doi.org/10.1002/sim.3440" }
  - { name: "Seasonal baseline from the same weeks of earlier years", citation: "Stroup DF et al. (1989). Stat Med 8:323–332", url: "https://doi.org/10.1002/sim.4780080312" }
changed:
  - "The district's season is the median, over its established units, of each unit's seasonal baseline divided by its yearly average: no model to fit, nothing that can fail to converge."
  - "The new unit's level comes from its own recent reports. So a small health post and a large hospital share the season's timing, but not its size."
  - "The spread is taken from the 90th centile of the unit's own departures, so an old outbreak does not widen it."
evidence:
  - { figure: "80.5% vs 56.1%", label: "outbreaks found at units with one year of reports, with and without the district's season (trial T4, 10 repeats)" }
  - { figure: "10 of 10", label: "repeats in which borrowing the season found more outbreaks" }
  - { figure: "56%", label: "found by a machine-learning model trained on the whole district in an earlier, exploratory test" }
sources:
  - { label: "Trial protocol, written before the trials ran", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-protocol/" }
  - { label: "All trial results", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-results/" }
  - { label: "The method, its assumptions and their tests", url: "https://public-health-repos.github.io/EpiSphere/evidence/methods/" }
  - { label: "Download EpiSphere to run it on your own computer", url: "https://github.com/Public-Health-Repos/EpiSphere#readme" }
updated: 2026-12-09
order: 2
---
New health facilities open, new diseases are added to the reporting list, and new reporting systems start from nothing. For their first two years, a seasonal method has no past to compare with. EpiSphere used to fall back on the last few weeks, which cannot tell the start of the rains from the start of an outbreak.

Other units in the same district already know the season: they share the climate. So a new unit now borrows the season's timing from them, and takes its size from its own reports.

**What we tested.** In trial T4, simulated districts of 12 units shared one season but differed in size. Four units had reported for only one year. We ran EpiSphere with and without the district's season, with the same number of false alarms allowed. Both were scored on the new units' outbreaks, in 10 repeats on fresh districts.

**What we found.** With the district's season, EpiSphere found 80.5% of the new units' outbreaks. Without it, it found 56.1%. It found more in every one of the 10 repeats (verdict *Better*). In an earlier exploratory test, a gradient-boosted machine-learning model trained on all units of the district found 56%.

**What it assumes, and how to check.** That units in a district share the timing of the season. EpiSphere's model checks measure this on a district's own reports, as the correlation of each unit's season with the district's.

**What it cannot tell you yet.** Simulated districts only. Real districts may have units whose seasons differ, for example highland and lowland facilities. Partner trials will show how often that matters.
