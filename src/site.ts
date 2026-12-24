/** Site-wide settings. Edit here; every page reads from this file. */
export const site = {
  name: 'Africa Public Health Task Force',
  short: 'APHTF',
  tagline: 'So the next pandemic finds Africa ready.',
  description:
    'The Africa Public Health Task Force was founded in Zambia in 2026. It publishes open health data on 54 African countries, disease models anyone can run, and free software for finding outbreaks. It is recruiting its founding team.',
  repo: 'https://github.com/Public-Health-Repos/Africa-Public-Health-Task-Force',
  /**
   * Public contact address for enquiries, applications and consultation requests.
   * The founder chose this address for use on the website. Replace it here once the task
   * force has its own mailbox. If it is empty, forms fall back to the GitHub channel below.
   */
  contactEmail: 'chisunkamoses69@gmail.com',
  /** Optional form backend (for example a Formspree endpoint). Empty = forms open the visitor's email app. */
  formEndpoint: '',
  founded: 2026,
  base: 'Copperbelt, Zambia',
  /**
   * Where our courses are taught. Each course links to its own page there; this address is used for
   * "all courses" links. Leave url empty until the iLearnZed page for the task force is live.
   */
  learning: { name: 'iLearnZed', url: '' },
};

/** What we say about the few forecasting methods that we do not describe in public. The same words wherever they come up. */
export const inHouse = 'A few forecasting methods we are developing are kept in-house. When we offer one, its test record is published with it. None of them is behind a figure on this site.';

/** Who we are and what we stand for. Shown on the home page and on /task-force/. */
export const purpose = {
  vision: 'An Africa that sees health threats early, understands them and answers them with its own people and tools. The next pandemic then finds us ready.',
  mission:
    'To give African health systems a permanent team of practitioners from many disciplines. The team will find threats early and work out what will contain them. It will advise the people who decide, and build the tools they need.',
  how: 'We work in the open, on infectious disease, chronic disease and the climate that shapes both. We start in Zambia and southern Africa, and we work for the whole continent. The tools we build are free for anyone to use.',
  /** Why we exist, told as a short story. Used on /task-force/ and /partners/. Facts here are sourced on /climate/ and /software/. */
  story: [
    { lead: 'At the start of each week, a district surveillance officer opens the reports.', text: 'Dozens of health units, each with counts of malaria, diarrhoea, measles and more. Somewhere in those numbers there may be the start of an outbreak: a few more cases than usual, or a clinic that has gone quiet.' },
    { lead: 'The data are not missing. The time to read them is.', text: 'Fixed thresholds raise so many alarms that they are ignored. A slow rise looks normal until it is not. A unit that sends no report looks like a unit with no cases. In one study of 41 public health events in five countries, nearly half were not detected within seven days.' },
    { lead: 'And the pressure is growing.', text: 'Floods can bring cholera. Heat strains hearts and kidneys. Drought moves people away from their clinics. Climate change, infectious disease and chronic disease now arrive together, while most programmes still fund them one at a time.' },
    { lead: 'We started the task force to close that gap.', text: 'It is new, it is based in the Copperbelt of Zambia, and its founding team is still being recruited. We are building free, open tools that read the data a district already has. We are building models that test a response before it is needed, and courses that leave the skills behind.' },
    { lead: 'We do not ask anyone to take our word for it.', text: 'Our outbreak-detection methods are tested in trials whose rules are written down before the results are seen. Every result of these trials is published, including the ones that went against us. The next step is the hardest: testing on real district reports, with partners.' },
  ],
  /** The future the story points to. */
  storyEnd: 'If it works, an outbreak is found while it is still small, by the people closest to it, with tools they keep.',
  values: [
    { name: 'Evidence before opinion', text: 'We follow the data, show our sources and methods, and say plainly what we do not know. When we are wrong, we correct it in public.' },
    { name: 'Independence', text: 'We answer to the evidence and to the people it affects. Our advice is not for sale, and our funding will always be declared.' },
    { name: 'Openness', text: `Our data and our analysis are public, with sources named. Any ministry, student or journalist can check our numbers and build on them. ${inHouse}` },
    { name: 'One team, many disciplines', text: 'An outbreak is never the problem of one profession. We are recruiting epidemiologists, clinicians, environmental specialists and engineers to work side by side. Every piece of work shows whether someone from another discipline has reviewed it yet.' },
    { name: 'Usefulness on the ground', text: 'We measure ourselves by whether a health worker or a decision-maker could act on what we produced this week.' },
    { name: 'Equity', text: 'Every country and every district counts. We pay most attention where the burden is heaviest and the data are thinnest.' },
  ],
};

/**
 * Every page of the site, in five groups. The one place where a page gets its name: the menu, the tabs
 * under the header, the breadcrumbs, the footer and search all read it from here, so a page is never
 * called two things. A page belongs to one group only.
 */
export interface PageLink {
  href: string;
  label: string;
  /** One line under the name in the menu. */
  hint: string;
  /** Current only at this exact address, because other pages sit below it. */
  exact?: boolean;
}
export interface Section { id: 'data' | 'outbreaks' | 'models' | 'learn' | 'about'; label: string; blurb: string; pages: PageLink[] }
/** Pages still being built. They stay out of the menu, the footer, search and every list until their line here goes. */
const soon: string[] = [];
export const isOpen = (href: string): boolean => !soon.includes(href);
/** Where the files are: on a page of their own once it is open, until then in the library. */
export const downloads = isOpen('/data/') ? '/data/' : '/library/#open-data';

const every: Section[] = [
  {
    id: 'data', label: 'Data', blurb: 'Figures for every country and disease',
    pages: [
      { href: '/watch/countries/', label: 'Countries', hint: 'Choose a country: its figures, provinces and a two-page brief' },
      { href: '/watch/diseases/', label: 'Diseases', hint: 'Malaria, HIV, TB, diabetes and more, one page each' },
      { href: '/watch/explorer/', label: 'Data explorer', hint: 'Map, rank and chart any of 48 measures' },
      { href: '/watch/compare/', label: 'Compare two measures', hint: 'Put two on one chart and see whether they move together' },
      { href: '/watch/scorecard/', label: 'Health targets', hint: 'Which of 13 targets each country has met' },
      { href: '/watch/readiness/', label: 'Emergency readiness', hint: 'How ready each government says it is' },
      { href: downloads, label: 'Download data', hint: isOpen('/data/') ? 'Every table as a file, with a guide to its columns' : 'Every table behind the charts, as a file' },
    ],
  },
  {
    id: 'outbreaks', label: 'Outbreaks', blurb: 'What WHO has reported, and what to watch this week',
    pages: [
      { href: '/watch/', label: 'Today at a glance', hint: 'Outbreaks, readiness and rain on one page', exact: true },
      { href: '/watch/signals/', label: 'Outbreak notices', hint: 'Two years of WHO’s notices on Africa, to read or play back' },
      { href: '/watch/bulletin/', label: 'Weekly bulletin', hint: 'The week on a few dated pages, to print or share' },
      { href: '/watch/climate/', label: 'Rain watch', hint: 'Rain in 54 cities: the last 30 days and the next 7' },
    ],
  },
  {
    id: 'models', label: 'Models', blurb: 'Try what happens if',
    pages: [
      { href: '/models/', label: 'Model Lab', hint: 'Disease models you can run yourself', exact: true },
      { href: '/models/measles-school/', label: 'Measles in one school', hint: 'A simulation with your country’s vaccine coverage' },
      { href: '/watch/outlook/', label: 'Road to 2030', hint: 'Will a country reach its goal? Play 100 possible futures' },
      { href: '/breakthroughs/', label: 'Breakthroughs', hint: 'New methods on trial, with their test results' },
      { href: '/software/', label: 'Software', hint: 'EpiSphere, to try now, and two tools we plan' },
    ],
  },
  {
    id: 'learn', label: 'Learn', blurb: 'Words, methods and reading',
    pages: [
      { href: '/watch/guess/', label: 'Draw your guess', hint: 'Draw the line first, then see what happened' },
      { href: '/glossary/', label: 'Words explained', hint: 'Health and statistics words in plain language' },
      { href: '/methods/', label: 'How we work it out', hint: 'Every method, with its assumptions and tests' },
      { href: '/standards/', label: 'Can I trust these numbers?', hint: 'Our rules, the limits, today’s check and our mistakes' },
      { href: '/briefings/', label: 'Briefings', hint: 'Short articles about our methods and our work' },
      { href: '/climate/', label: 'Climate and health', hint: 'How heat, floods and drought change disease' },
      { href: '/research/', label: 'Research', hint: 'The questions we are working on' },
      { href: '/library/', label: 'Templates and files', hint: 'Forms for line lists and situation reports' },
      { href: '/videos/', label: 'Videos', hint: 'Our videos, as they come out' },
      { href: '/courses/', label: 'Courses', hint: 'Our courses, as they open' },
    ],
  },
  {
    id: 'about', label: 'About us', blurb: 'People, partners and contact',
    pages: [
      { href: '/task-force/', label: 'Who we are', hint: 'Our people, mission and how we are run' },
      { href: '/partners/', label: 'Partner with us', hint: 'For NGOs, funders and donors' },
      { href: '/advisory/', label: 'Ask for help', hint: 'For ministries and health institutes' },
      { href: '/join/', label: 'Join us', hint: 'Open seats in every working group' },
      { href: '/new/', label: 'What is new', hint: 'Everything published or corrected, newest first' },
      { href: '/press/', label: 'Press', hint: 'Facts, approved wording and our seal' },
      { href: '/roadmap/', label: 'Roadmap', hint: 'What comes next' },
      { href: '/contact/', label: 'Contact', hint: 'Write to us or report a mistake' },
    ],
  },
];
export const sections: Section[] = every.map((s) => ({ ...s, pages: s.pages.filter((p) => isOpen(p.href)) }));
/** The page of the menu an address belongs to. Addresses nest (/watch/explorer/ is below /watch/), so the longest match wins. */
export function pageAt(path: string): { section: Section; page: PageLink } | undefined {
  return sections.flatMap((section) => section.pages.map((page) => ({ section, page })))
    .filter(({ page }) => path.startsWith(page.href))
    .sort((a, b) => b.page.href.length - a.page.href.length)[0];
}
/** The pages behind "Can I trust these numbers?", which share one row of tabs. */
export const trustPages: PageLink[] = [
  { href: '/standards/', label: 'Our rules', hint: 'How we work, and what we will not do' },
  { href: '/methods/', label: 'How we work it out', hint: 'Every method, with its assumptions and tests' },
  { href: '/limitations/', label: 'Limits', hint: 'What each page cannot tell you' },
  { href: '/sources/', label: 'Today’s data check', hint: 'What passed, what was held back, and when each source answered' },
  { href: '/corrections/', label: 'Corrections', hint: 'What we got wrong, for how long, and what stops it now' },
];
/**
 * The row of tabs under the header: the pages of the group an address belongs to, or the five behind "Can I trust these
 * numbers?", which begin with the way back to the row they come from. A brief is a sheet of paper and has no tabs.
 */
export function tabsAt(path: string) {
  const at = pageAt(path), trusted = trustPages.find((p) => path.startsWith(p.href));
  const pages = path.endsWith('/brief/') ? [] : trusted ? trustPages : at?.section.pages ?? [];
  // "‹ Learn" opens the first page that shows the row of that group.
  const above = trusted && sections.find((s) => s.pages.some((p) => p.href === trustPages[0].href));
  const back = above?.pages.find((p) => !trustPages.some((t) => t.href === p.href));
  return {
    label: trusted ? 'Can I trust these numbers?' : at?.section.label ?? '',
    pages: pages.length > 1 ? pages : [],
    current: trusted ?? at?.page,
    back: above && back ? { href: back.href, label: above.label } : undefined,
  };
}

export const groups = [
  { id: 'surveillance', name: 'Surveillance and Epidemic Intelligence', short: 'Surveillance', blurb: 'Signal detection, outbreak investigation support, line-list analysis and the weekly reading of what is moving on the continent.' },
  { id: 'modelling', name: 'Modelling and Biostatistics', short: 'Modelling', blurb: 'Transmission models, forecasting, study design, sample-size and analysis plans that hold up to scrutiny.' },
  { id: 'clinical', name: 'Clinical and Case Management', short: 'Clinical', blurb: 'Doctors, nurses and laboratory scientists who will check our analysis against what happens at the bedside and in the laboratory.' },
  { id: 'environment', name: 'Environment, Climate and One Health', short: 'Environment', blurb: 'Water, sanitation, vectors, animal health, heat and climate: the conditions that decide where the next outbreak starts and who it hurts most.' },
  { id: 'engineering', name: 'Digital Health Engineering', short: 'Engineering', blurb: 'Surveillance, case-management and facility-records software built for low bandwidth, power cuts and real clinics.' },
  { id: 'policy', name: 'Policy and Advisory', short: 'Policy', blurb: 'Turning evidence into briefs, protocols and recommendations a ministry can act on this week.' },
] as const;

export type GroupId = (typeof groups)[number]['id'];
