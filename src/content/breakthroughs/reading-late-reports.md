---
title: "Reading late reports correctly"
summary: "A report that follows silent weeks is compared with what is usual for all of those weeks together. The method does not use such reports when it learns what a single week looks like."
problem: "When a clinic misses a week and sends both weeks' cases together, most methods read the catch-up report as an outbreak, or learn it as normal."
status: On trial
product: { name: "EpiSphere", url: "https://public-health-repos.github.io/EpiSphere/" }
builtOn:
  - { name: "Farrington method", citation: "Farrington CP et al. (1996). J R Stat Soc A 159:547–563", url: "https://doi.org/10.2307/2983331" }
  - { name: "Improved Farrington method", citation: "Noufaily A et al. (2013). Stat Med 32:1206–1222", url: "https://doi.org/10.1002/sim.5595" }
changed:
  - "A report after up to three silent weeks is compared with the usual count for all of those weeks together, with their combined spread. We found no published detection method that does this."
  - "Such reports are left out when the method learns what one week looks like. Our own calibration check found they made the line too strict."
  - "A district can switch the rule off. EpiSphere's model checks estimate, from the district's own reports, whether missed weeks' cases do arrive late."
evidence:
  - { figure: "+3 to +12.5 points", label: "more outbreaks found when 25% to 100% of missed weeks' cases arrive late, with the same number of false alarms allowed (trial T1, 10 repeats each)" }
  - { figure: "84.5% vs 61.6%", label: "outbreaks found by EpiSphere and by improved Farrington, with 15% of weeks missing and half their cases sent late (trial T3)" }
  - { figure: "−1.8 points", label: "the cost when no case ever arrives late. The model checks tell a district when to switch the rule off." }
sources:
  - { label: "Trial protocol, written before the trials ran", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-protocol/" }
  - { label: "All trial results", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-results/" }
  - { label: "The method, its assumptions and their tests", url: "https://public-health-repos.github.io/EpiSphere/evidence/methods/" }
  - { label: "Download EpiSphere to run it on your own computer", url: "https://github.com/Public-Health-Repos/EpiSphere#readme" }
updated: 2026-12-09
order: 1
---
Health units miss weeks. In many districts the clinic then sends the missed weeks' cases with its next report. To a detection method that report looks like a sudden rise, and an officer is sent to chase an outbreak that is only paperwork. Worse, once that report is in the history, the method learns that such weeks are normal. The next real rise then has to be larger before it is seen.

**What we tested.** In trial T1 we compared EpiSphere with and without the catch-up rule on simulated reports. In them, 0%, 25%, 50%, 75% or 100% of missed weeks' cases arrive late. Each comparison was repeated 10 times on fresh simulated districts. Both versions were allowed the same number of false alarms, and both were scored on exactly the same outbreaks.

**What we found.** Wherever late cases exist, the rule found more outbreaks. The gain was 3.0 points when a quarter of missed weeks' cases arrive late. It was 7.9 points at half, and 12.5 points when all of them do. Each of these was verdict *Better* under rules fixed before the trial. Where no case ever arrives late, the rule cost 1.8 points. That is why it can be switched off, and why EpiSphere checks a district's own reports to say which setting fits.

Trial T2 tested the second change: leaving catch-up reports out of what the method learns. With it, an ordinary week crossed the line about 1.1% of the time, close to the promised 1%. Without it, only 0.6% did, so the line was stricter than intended and found fewer outbreaks.

**What it cannot tell you yet.** These are simulated reports. Testing on real district reports, with partners, follows a [protocol frozen before any partner's data are seen](https://public-health-repos.github.io/EpiSphere/evidence/partner-trial/). It becomes confirmed only when a body outside the task force has done the same and says so.
