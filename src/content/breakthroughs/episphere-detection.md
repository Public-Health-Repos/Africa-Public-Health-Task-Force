---
title: "Outbreak detection that holds up when reports are incomplete"
summary: "EpiSphere's whole method, against the methods health agencies use today, on the same simulated reports, with the same number of false alarms allowed."
problem: "District reports arrive late and incomplete, and the methods most agencies use were built for complete national laboratory data."
status: On trial
product: { name: "EpiSphere", url: "https://public-health-repos.github.io/EpiSphere/" }
builtOn:
  - { name: "Improved Farrington method, used by the UK Health Security Agency", citation: "Noufaily A et al. (2013). Stat Med 32:1206–1222", url: "https://doi.org/10.1002/sim.5595" }
  - { name: "Farrington method", citation: "Farrington CP et al. (1996). J R Stat Soc A 159:547–563", url: "https://doi.org/10.2307/2983331" }
  - { name: "EARS, the CDC's Early Aberration Reporting System", citation: "Hutwagner L et al. (2003). J Urban Health 80(Suppl 1):i89–i96", url: "https://doi.org/10.1007/PL00022319" }
  - { name: "Seasonal regression", citation: "Serfling RE (1963). Public Health Rep 78:494–506" }
changed:
  - "A robust negative-binomial baseline from the same weeks of up to five earlier years, with past outbreaks down-weighted and no regression to fit."
  - "A level adjustment for growing populations that cannot run away the way a trend term can."
  - "A two-weeks-running rule for slow outbreaks, matched in probability to the single-week rule."
  - "The catch-up rule for late reports and the district's season for new units."
evidence:
  - { figure: "8 of 8", label: "comparisons won against all four established methods when half of missed weeks' cases arrived late, at 3% and 15% of weeks missing (trial T3)" }
  - { figure: "87% vs 61%", label: "outbreaks found by EpiSphere and by EARS C2 with complete, on-time reports" }
  - { figure: "−3.3 points", label: "behind seasonal regression with no late reports, 15% of weeks missing and the catch-up rule left on: a loss we publish as it is. With the rule off, as its checks advise, as good (trial T7)" }
sources:
  - { label: "Trial protocol, written before the trials ran", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-protocol/" }
  - { label: "Partner trial protocol, for testing on real reports", url: "https://public-health-repos.github.io/EpiSphere/evidence/partner-trial/" }
  - { label: "All trial results", url: "https://public-health-repos.github.io/EpiSphere/evidence/trial-results/" }
  - { label: "The method, its assumptions and their tests", url: "https://public-health-repos.github.io/EpiSphere/evidence/methods/" }
  - { label: "Download EpiSphere to run it on your own computer", url: "https://github.com/Public-Health-Repos/EpiSphere#readme" }
updated: 2026-12-09
order: 3
---
We built every method from its published paper and gave each one the same simulated district reports, with outbreaks of known date and size. Each was allowed the same number of false alarms, set on separate simulated units, and scored on how many outbreaks it found. Trial T3 repeated this 10 times under each of four conditions. The rules for calling a result *Better*, *As good* or *Worse* were written before it ran.

**With late reports, EpiSphere was Better than all four** established methods in both conditions tested. With half of missed weeks' cases sent late and 15% of weeks missing, it found 84.5% of outbreaks. Improved Farrington found 61.6%, seasonal regression 65.9%, the original Farrington method 54.7% and EARS C2 49.3%.

**With complete, on-time reports, the picture is mixed.** EpiSphere was Better than the original Farrington method and EARS C2 in every condition. Against the two strongest methods it was Better than improved Farrington and as good as seasonal regression when 3% of weeks were missing. But when 15% of weeks were missing and no case ever arrived late, it was 3.3 points behind seasonal regression (verdict *Worse*). It could not be separated from improved Farrington. In that setting its catch-up rule is the wrong choice, and its own model checks say so. A further trial (T7), also written before it ran, switched the rule off as the checks advise. EpiSphere was then *as good as* seasonal regression and improved Farrington in all four comparisons. With 15% of weeks missing it found 85.0% of outbreaks, against 85.8% and 83.5%. The first result stands as published; the second shows the setting matters, and EpiSphere does not yet choose it on its own.

**Machine learning.** Gradient-boosted trees, a neural network and an isolation forest were tested the same way (trial T5, 3 repeats because the models are slow to fit). In this test 8% of weeks were missing, and half of the missed weeks' cases were sent late. EpiSphere found 87.8% of outbreaks, and the three models 68.7% to 69.5%: verdict *Better* against each. On these reports the models had nothing to learn that a seasonal count model does not already capture. None of them can say how often it will raise a false alarm.

**What it cannot tell you yet.** Every figure here comes from simulated reports. The next step is a test on real district reports, with partners. Its [rules are fixed before any partner's data are seen](https://public-health-repos.github.io/EpiSphere/evidence/partner-trial/). Outbreaks will come from the district's own records, listed by people who have not seen any method's signals. EpiSphere must find more of them than the district's current rule, with the same number of alarms. The trial needs 85 recorded outbreaks across partners. Each partner's reports can stay on its own computer; only totals are shared. EpiSphere becomes confirmed only when a body outside the task force has tested it and says so.
