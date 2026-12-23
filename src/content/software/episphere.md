---
name: "EpiSphere"
summary: "Open-source software for district disease surveillance. Each week it shows which reported counts are above what is usual. It also shows which health units sent no report, so an officer knows who to call."
category: Disease surveillance
stage: Prototype
users: "District and national surveillance officers, public health institutes"
features:
  - "Weekly counts added from a CSV file, with every refused row explained before anything is saved"
  - "Signals: counts above what is usual for that unit at that time of year, each with its reason"
  - "Silent units: who sent no report, never counted as zero cases"
  - "A record of what was found when each signal was checked"
  - "A two-year chart for every unit and disease, with the usual range behind it"
  - "Model checks: tests the method's assumptions on your own reports"
  - "How strong the evidence is behind every signal"
  - "Runs offline on one computer and stores weekly counts only, with no patient records"
stack: [Python, SQLite]
home: https://public-health-repos.github.io/EpiSphere/
try: https://public-health-repos.github.io/EpiSphere/try/
demo: https://public-health-repos.github.io/EpiSphere/demo/
repo: https://github.com/Public-Health-Repos/EpiSphere#readme
urgent: "A health system has 7 days to detect a suspected outbreak under the 7-1-7 target. In a study of 41 public health events in five countries, nearly half were not detected in that time."
important: "An outbreak that doubles every week is 8 times larger after three weeks unnoticed. The counts that would show it are already collected. They need to be read the day they arrive."
needSource: { label: "Bochner and others, Lancet Global Health, 2023", url: "https://doi.org/10.1016/S2214-109X(23)00133-X" }
updated: 2026-12-09
order: 1
---
EpiSphere is where the task force's surveillance thinking becomes software. It does one job: each week it shows a district surveillance officer which counts need a call.

Try it on your own data. It runs inside your browser, and there is nothing to install. Your reports stay on your computer: nothing is sent to us or to anyone else. Then tell us whether it worked and what we can improve, using the form at the bottom of this page.

Its method has been tested on simulated reports. There it found 85% to 92% of outbreaks, at about two to three false alarms a week across a district. It is on trial: the next step is a test on real reports, with partners, whose [rules are fixed before any data are seen](https://public-health-repos.github.io/EpiSphere/evidence/partner-trial/). What we improved over the published methods, and the trials behind each claim, are on our [Breakthroughs](/breakthroughs/) page. Every assumption, and the test for it, is in its [methods](https://public-health-repos.github.io/EpiSphere/evidence/methods/).

EpiSphere is open source under the GNU Affero General Public License, version 3.
