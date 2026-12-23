---
title: "Outbreak detection sandbox"
summary: "Simulate two years of weekly case counts, hide an outbreak in them, and see whether a standard alert threshold finds it, and how many false alarms it raises on the way."
engine: detection
disease: Any notifiable disease
status: On trial
version: "0.1"
updated: 2026-12-03
authors: [moses-chisunka]
question: "How sensitive can an alert threshold be before health workers stop trusting it?"
assumptions:
  - "Weekly counts are Poisson draws around a mean with a 52-week seasonal cycle."
  - "The outbreak adds a bell-shaped excess on top of the usual pattern."
  - "The detection rule is in the style of the EARS C2 method (a moving baseline with a two-week guard band)."
limitations:
  - "Real surveillance data have reporting delays, missing weeks, holidays and changing case definitions."
  - "Counts in real data are usually more variable than Poisson, which produces more false alarms than shown here."
  - "One simulated series is one draw. Change the random draw before trusting a conclusion."
order: 4
---
Every surveillance system has to answer the same question each week: is this more than we expect? A threshold rule answers it automatically. Set the threshold low and it catches small outbreaks early but cries wolf; set it high and it stays quiet until the outbreak is obvious to everyone.

Use this sandbox to feel that trade-off. Try the *Small, slow outbreak* scenario with the standard rule, then with the sensitive rule, and count the false alarms each time. The same family of methods runs inside [EpiSphere](https://public-health-repos.github.io/EpiSphere/), our surveillance software, which you can [try on your own data](https://public-health-repos.github.io/EpiSphere/try/). Then tell us whether it worked and what we can improve.
