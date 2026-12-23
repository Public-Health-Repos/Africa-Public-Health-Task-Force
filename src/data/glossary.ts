/**
 * Plain-language glossary of the terms used across the site.
 * Keep each definition to what a journalist or a first-year student needs.
 * `see` points to the page where the term is used.
 */
export interface Term {
  term: string;
  also?: string;
  text: string;
  see?: { href: string; label: string };
}

export const glossary: Term[] = [
  { term: 'Age-standardised rate', text: 'A rate adjusted so that two populations can be compared as if they had the same age structure. Without it, a country with many older people looks sicker than a young country even when the risk at each age is the same.' },
  { term: 'Attack rate', text: 'The share of a defined group who fall ill during an outbreak. It is a proportion over the whole outbreak, not a rate per year.' },
  { term: 'Basic reproduction number', also: 'R0', text: 'The average number of people one infectious person would infect in a population where nobody is immune and nothing is done. Above 1, an outbreak can grow; below 1, it dies out.', see: { href: '/models/', label: 'Model Lab' } },
  { term: 'Case definition', text: 'The agreed rule for counting someone as a case: usually a combination of symptoms, place, time and laboratory result. Suspected, probable and confirmed cases follow different rules, so counts are only comparable when the definition is the same.' },
  { term: 'Case fatality ratio', also: 'CFR', text: 'Deaths among people counted as cases, divided by the number of cases. It depends on who gets counted: when only the sickest are tested, the ratio looks higher than the true risk of dying.' },
  { term: 'Confidence interval', text: 'A range around an estimate that shows how much it could move through chance alone. A wide interval means the data cannot pin the number down. It does not cover errors in how the data were collected.' },
  { term: 'Coverage', text: 'The share of people who need a service and receive it, for example children given a vaccine dose. Coverage says the service was delivered, not that it worked.', see: { href: '/briefings/', label: 'Briefings' } },
  { term: 'Disease Outbreak News', also: 'DON', text: 'Notices the World Health Organization publishes about confirmed or potential public health events of concern. They are a formal, narrow signal: many outbreaks never appear in one.', see: { href: '/watch/signals/', label: 'Outbreak notices' } },
  { term: 'Effective coverage', text: 'Coverage discounted for whether the service still does its job: a bed net that is torn, or a vaccine that was stored warm, counts for less than one that works.' },
  { term: 'Effective reproduction number', also: 'Rt', text: 'The average number of people one infectious person infects at a given moment, given current immunity and control measures. It changes over an outbreak; the aim of a response is to hold it below 1.' },
  { term: 'Elimination', text: 'Reducing a disease to zero new locally acquired cases in a defined area, with continued measures needed to keep it there. Eradication is the same result worldwide and permanently.' },
  { term: 'Endemic', text: 'Constantly present in a place at a level that is expected. Endemic does not mean mild: malaria is endemic across much of Africa.' },
  { term: 'Epidemic', also: 'outbreak', text: 'More cases of a disease than expected in a place and period. "Outbreak" usually describes a smaller or more localised epidemic. A pandemic is an epidemic that has spread across several countries or continents.' },
  { term: 'Epidemic curve', text: 'A chart of new cases by date of onset. Its shape suggests how the disease is spreading: a single sharp peak points to one shared source, successive waves to spread from person to person.' },
  { term: 'Epidemiological week', also: 'epi week', text: 'A standard numbered week used so that surveillance reports from different places line up. This site uses ISO weeks, which run Monday to Sunday.', see: { href: '/watch/bulletin/', label: 'Weekly bulletin' } },
  { term: 'Excess mortality', text: 'Deaths above the number expected for a place and period, from all causes. It captures deaths a surveillance system missed, as well as deaths caused indirectly by an emergency.' },
  { term: 'Herd immunity threshold', text: 'The share of a population that must be immune for each case to infect, on average, fewer than one other person. In the simplest model it equals 1 minus 1/R0.' },
  { term: 'Incidence', text: 'New cases arising in a population over a period, usually given per 1,000 or 100,000 people per year. Incidence measures how fast a disease is spreading or appearing.' },
  { term: 'Incubation period', text: 'The time from infection to first symptoms. It sets how long contacts must be followed and how far back investigators look for the source.' },
  { term: 'Indicator', text: 'One measured quantity tracked over time and across countries, such as measles vaccine coverage or the prevalence of raised blood pressure. Each indicator on this site names its source and the year the figure refers to.', see: { href: '/watch/explorer/', label: 'Data explorer' } },
  { term: 'International Health Regulations', also: 'IHR (2005)', text: 'The legally binding agreement under which countries build the capacity to detect, report and respond to public health events, and notify the World Health Organization of events that may be of international concern.', see: { href: '/watch/readiness/', label: 'Emergency readiness' } },
  { term: 'Line list', text: 'A table with one row per case and one column per fact about it: age, sex, place, date of onset, laboratory result, outcome. It is the working record of an outbreak investigation.', see: { href: '/library/', label: 'Templates and files' } },
  { term: 'Maternal mortality ratio', text: 'Deaths of women from causes related to pregnancy or childbirth, per 100,000 live births. The goal for the world is fewer than 70, and for any one country no more than 140 (twice the global goal).', see: { href: '/watch/scorecard/', label: 'Health targets' } },
  { term: 'Median', text: 'The middle value when countries are ranked: half sit above it and half below. The Africa median on this site is the middle country, not an average weighted by population.' },
  { term: 'Modelled estimate', text: 'A figure produced by a statistical model that combines surveys, registries and other sources, rather than a direct count. Estimates fill gaps where data are thin, and they are revised when new data arrive.', see: { href: '/standards/', label: 'Our rules' } },
  { term: 'Neonatal mortality rate', text: 'Deaths in the first 28 days of life per 1,000 live births. The global target is 12 or fewer.' },
  { term: 'Noncommunicable disease', also: 'NCD, chronic disease', text: 'A long-lasting condition that does not pass from person to person, chiefly heart disease and stroke, cancer, diabetes and chronic lung disease.', see: { href: '/watch/diseases/', label: 'Diseases' } },
  { term: 'One Health', text: 'An approach that treats human, animal and environmental health as one system, because most new infections in people begin in animals and are shaped by land, water and climate.' },
  { term: 'Premature mortality', text: 'On this site, the probability of dying between the ages of 30 and 70 from heart disease, cancer, diabetes or chronic lung disease. The global target is a one-third reduction from 2015 to 2030.' },
  { term: 'Prevalence', text: 'The share of a population that has a condition at a point in time. Prevalence counts everyone living with the condition; incidence counts only new cases.' },
  { term: 'Sensitivity and specificity', text: 'Sensitivity is the share of true cases a test or alert system catches. Specificity is the share of non-cases it correctly leaves alone. Raising one usually lowers the other.' },
  { term: 'Serial interval', text: 'The time between the start of symptoms in one case and in the person they infect. Together with the reproduction number, it sets how fast an outbreak grows.' },
  { term: 'Signal', text: 'A piece of information that may point to a public health event and needs checking. A signal is not a confirmed outbreak.', see: { href: '/watch/signals/', label: 'Outbreak notices' } },
  { term: 'Situation report', also: 'sitrep', text: 'A short, regular report during an outbreak that states what is known, what has changed since the last report and what is being done.', see: { href: '/library/', label: 'Templates and files' } },
  { term: 'SPAR', also: 'State Party Self-Assessment Annual Report', text: 'The yearly self-assessment each country submits on its capacities under the International Health Regulations, scored from 0 to 100. Scores are reported by governments themselves and are not independently verified.', see: { href: '/watch/readiness/', label: 'Emergency readiness' } },
  { term: 'Surveillance', text: 'The continuous collection, analysis and interpretation of health data, and getting the result to the people who can act on it. Indicator-based surveillance uses routine reports; event-based surveillance scans news, rumours and other unstructured sources.' },
  { term: 'Sustainable Development Goals', also: 'SDGs', text: 'The goals agreed by United Nations member states for 2030. Goal 3 covers health and sets several of the targets tracked in our scorecard.', see: { href: '/watch/scorecard/', label: 'Health targets' } },
  { term: 'Under-five mortality rate', text: 'The probability that a child born today dies before their fifth birthday, per 1,000 live births. The global target is 25 or fewer.' },
  { term: 'Under-reporting', text: 'The gap between cases that occur and cases that reach official counts, because people do not seek care, are not tested or are not reported. A low count can mean little disease or little looking.' },
  { term: 'Universal health coverage', also: 'UHC', text: 'Everyone receiving the health services they need without financial hardship. The service coverage index summarises access to essential services on a scale from 0 to 100.' },
  { term: 'Zoonosis', text: 'An infection that passes from animals to people, such as Ebola, Rift Valley fever, rabies and mpox.' },
];

export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
