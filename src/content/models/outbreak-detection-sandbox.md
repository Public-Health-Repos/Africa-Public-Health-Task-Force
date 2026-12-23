---
title: "Outbreak detection sandbox"
summary: "Two years of made-up weekly case counts, with one outbreak hidden in them. Does a standard alert rule find it, and how many false alarms does it raise?"
engine: detection
disease: Any disease reported weekly
status: On trial
version: "0.2"
updated: 2026-12-23
authors: [moses-chisunka]
question: "How many false alarms is an earlier warning worth?"
assumptions:
  - "Ordinary weeks here differ only by chance. In real reports neighbouring weeks are often alike. Then this rule raises more false alarms than shown here."
  - "The usual number of cases rises and falls once a year."
  - "The outbreak adds cases that rise to a peak and then fall again, in the shape of a bell."
  - "Any alert in a week of the outbreak counts as finding it, even when it comes by chance."
  - "The rule is in the style of EARS C2. It learns what is normal from the weeks before, and leaves out the last two."
  - "The rule never takes ordinary weeks to vary by less than 0.5 cases. The first weeks have no alert line, because there is nothing to compare them with yet."
limitations:
  - "Real reports come late, have missing weeks and holidays, and sometimes change what counts as a case."
  - "The chart shows one run of luck. Move the random draw, or show the doubt, before you trust a conclusion."
  - "The settings are examples. They are not fitted to a real disease or place."
order: 4
---
Every week a surveillance team asks the same question: are these more cases than usual? An alert rule answers it automatically. A low alert line finds small outbreaks early, but it raises many false alarms. A high line raises few, but it stays silent until the outbreak is large.

### Try it

Choose *Small and slow*, first with *Standard: 3 SD* and then with *Sensitive: 2 SD*. Both find this outbreak in its sixth week. The standard rule raises 2 false alarms, the sensitive rule 7.

That is one run of luck. Turn on *Show the doubt* to repeat it 200 times. The standard rule then finds the outbreak in 136 of 200 runs, and the sensitive rule in 196. So the sensitive rule misses fewer outbreaks, and pays for it with more false alarms.

Part of this is luck. With no outbreak at all, an alert still falls in those 14 weeks by chance. That happens in 64 of 200 runs with the standard rule, and in 150 with the sensitive rule.

### From here to real reports

[EpiSphere](https://public-health-repos.github.io/EpiSphere/), our free surveillance software, also draws an alert line. It learns from the same weeks of earlier years, and it can read reports that come late. You can [try it on your own data](https://public-health-repos.github.io/EpiSphere/try/), and see [how we tested it](/breakthroughs/episphere-detection/). Then tell us whether it worked, and what we can improve.

*Updated on 23 December 2026. The old version counted one outbreak week too many. It also counted the first weeks as weeks without a false alarm, although no alert was possible then. [What we corrected](/corrections/).*
