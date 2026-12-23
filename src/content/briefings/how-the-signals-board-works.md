---
title: "How our outbreak signals board works, and what it cannot see"
summary: "Our page of outbreak notices updates itself from WHO Disease Outbreak News. Here is how it works, and why it is never a complete picture."
date: 2026-12-03
updated: 2026-12-23
type: Methods note
authors: [moses-chisunka]
scope: Africa-wide
tags: [surveillance, methods, data sources]
---
The [outbreak notices board](/watch/signals/) is the most visible live part of this site, so it deserves the most careful explanation.

## What it does

Twice a day, an automated job asks the World Health Organization's Disease Outbreak News (DON) service for its most recent notices. Our pipeline keeps the notices from the last two years that concern Africa. Notices about the same disease count as one event until 120 days pass without a new one. Notices about a whole region, or about several parts of the world, are listed apart with the countries they mention. No person edits the feed. Each entry links back to the original WHO notice, which is always the authority.

## What it cannot see

WHO publishes a Disease Outbreak News notice when it judges that an event meets specific criteria. Examples are unusual severity, international spread or the need for international attention. That makes the feed reliable, and it also makes it narrow.

- **It is not a count of outbreaks.** Many outbreaks, including large cholera and measles outbreaks, are handled nationally and never appear in it.
- **It lags.** A notice follows verification, so an event is usually days or weeks old when it is published.
- **Silence is not safety.** A country with no notice may simply have weaker detection or reporting.
- **Our grouping is mechanical.** We group by disease name and time. Two unrelated outbreaks of the same disease in the same months will appear as one event.

## Why we publish it anyway

Because a narrow, trustworthy signal that is always current is a better starting point than a broad one that is out of date. The board answers one question well: *what has WHO formally told the world about Africa lately?*

The fuller picture needs sources that are not yet open or machine-readable: national situation reports, weekly IDSR bulletins and regional epidemic intelligence reports. Bringing those in, with the permission and partnership of the institutions that produce them, is on our [roadmap](/roadmap/).

## Check our work

The same steps run every time, and they are written out in plain words under [how we work it out](/methods/#events). If you find a notice we have missed or grouped wrongly, [tell us](/corrections/#report).

*Updated on 23 December 2026. An earlier version said that the board is read once a day. It has been read twice a day since 14 December. It also said that we keep only notices with an African country or the African Region in the headline. Notices about several parts of the world are now listed too, and our [corrections](/corrections/#wider-notices) say what was missing before.*
