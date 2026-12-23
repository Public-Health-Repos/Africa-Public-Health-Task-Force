import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';
import { ytId, series as videoSeries, pillars, audiences } from './lib/video';
import { filled } from './lib/filled';

/** Every file of a folder. A field that was left empty in the editor counts as not given (src/lib/filled.ts). */
const md = (dir: string): Loader => {
  const all = glob({ pattern: '**/*.{md,mdx}', base: `./src/content/${dir}` });
  return { ...all, load: (context) => all.load({ ...context, parseData: (entry) => context.parseData({ ...entry, data: filled(entry.data) }) }) } as Loader;
};
const groupId = z.enum(['surveillance', 'modelling', 'clinical', 'environment', 'engineering', 'policy']);

/**
 * Where a piece of writing applies. Authors choose whether it is about the whole
 * continent or about named countries, and may add provinces, regions or counties.
 * Countries are ISO3 codes ("ZMB"); areas are names as shown on the country atlas.
 */
const coverage = {
  scope: z.enum(['Africa-wide', 'Country-specific']).default('Africa-wide'),
  countries: z.array(z.string().length(3).transform((s) => s.toUpperCase())).default([]),
  areas: z.array(z.string()).default([]),
};
const needsCountry = (d: { scope: string; countries: string[] }) => d.scope !== 'Country-specific' || d.countries.length > 0;
const needsCountryMsg = { message: 'Choose at least one country, or set the scope to Africa-wide.', path: ['countries'] };

/**
 * Every model and method is published "On trial": tested by us, on simulated data or with partners.
 * It becomes "Confirmed" only when a body outside the task force has tested it and says so, named here.
 */
/**
 * Who reviewed a piece before publication. The site works out the review level itself
 * from members' working groups (see src/lib/review.ts); nobody types "reviewed" by hand.
 */
const review = {
  /** Members who reviewed it (ids from the people collection). Authors cannot review their own work. */
  reviewers: z.array(z.string()).default([]),
  /** Reviewers from outside the task force, named with their organisation. */
  externalReviewers: z.array(z.object({ name: z.string(), affiliation: z.string(), discipline: z.string().optional() })).default([]),
  reviewedOn: z.coerce.date().optional(),
  /** Who paid for this piece of work. Left out when nobody did. */
  funding: z.string().optional(),
};

const trialStatus = z.enum(['On trial', 'Confirmed']).default('On trial');
const confirmation = z.object({ body: z.string(), date: z.coerce.date(), url: z.string().url() });
const confirmedNeedsBody = (d: { status: string; confirmedBy?: unknown }) => d.status !== 'Confirmed' || Boolean(d.confirmedBy);
const confirmedNeedsBodyMsg = { message: 'A confirmed model must name the outside body that confirmed it (confirmedBy).', path: ['confirmedBy'] };

/** Blog and publications: analysis, methods notes, field notes, policy briefs, announcements. */
const briefings = defineCollection({
  loader: md('briefings'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    type: z.enum(['Situation analysis', 'Methods note', 'Policy brief', 'Field note', 'Announcement']),
    authors: z.array(z.string()).default([]),
    ...review,
    tags: z.array(z.string()).default([]),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    video: z.string().url().optional(),
    attachments: z.array(z.object({ label: z.string(), file: z.string() })).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    ...coverage,
  }).refine(needsCountry, needsCountryMsg),
});

const people = defineCollection({
  loader: md('people'),
  schema: z.object({
    name: z.string(),
    role: z.string(),
    discipline: z.string(),
    group: groupId,
    country: z.string().optional(),
    photo: z.string().optional(),
    credentials: z.string().optional(),
    links: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    /** One line under the name on the profile, in the member's own words. */
    headline: z.string().optional(),
    skills: z.array(z.string()).default([]),
    interests: z.array(z.string()).default([]),
    languages: z.array(z.string()).default([]),
    /** Shown as "Open to" on the profile: collaborations, consulting, speaking, mentoring. */
    openTo: z.array(z.string()).default([]),
    orcid: z.string().optional(),
    /** Interests a reader should know about, written to follow the name: "founded the company that sells this test". Shown on everything this member signs. */
    declares: z.string().optional(),
    /** --- Set by admins only. The member workspace cannot change the fields below. --- */
    /** GitHub username that may edit this profile from the member workspace. */
    github: z.string().optional(),
    access: z.enum(['admin', 'member']).default('member'),
    joined: z.coerce.date().optional(),
    founder: z.boolean().default(false),
    order: z.number().default(100),
  }),
});

/** Research outputs by members: papers, preprints, theses, reports, posters, talks, datasets. */
const publications = defineCollection({
  loader: md('publications'),
  schema: z.object({
    title: z.string(),
    type: z.enum(['Journal article', 'Preprint', 'Thesis', 'Report', 'Conference paper', 'Poster', 'Talk', 'Book chapter', 'Dataset', 'Protocol']),
    status: z.enum(['Published', 'Accepted', 'Under review', 'In preparation']).default('Published'),
    date: z.coerce.date(),
    /** Members who are authors (ids from the people collection). */
    members: z.array(z.string()).default([]),
    /** The full author list as it appears on the publication. */
    authorLine: z.string(),
    venue: z.string().optional(),
    doi: z.string().optional(),
    url: z.string().url().optional(),
    file: z.string().optional(),
    topics: z.array(z.string()).default([]),
    programme: z.string().optional(),
    /** True when the work was done under the task force's name; false for a member's own prior work. */
    taskForce: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

/** Research programmes: the questions the task force is organising work around. */
const programmes = defineCollection({
  loader: md('programmes'),
  schema: z.object({
    title: z.string(),
    question: z.string(),
    group: groupId,
    stage: z.enum(['Proposed', 'Recruiting collaborators', 'Active', 'Reporting']),
    lead: z.string().optional(),
    started: z.coerce.date().optional(),
    updated: z.coerce.date(),
    links: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
    order: z.number().default(100),
  }),
});

/** Portfolio projects that members show on their own profiles. */
const projects = defineCollection({
  loader: md('projects'),
  schema: z.object({
    title: z.string(),
    owner: z.string(),
    summary: z.string(),
    role: z.string().optional(),
    kind: z.enum(['Research', 'Software', 'Field work', 'Teaching', 'Data', 'Community']),
    status: z.enum(['Ongoing', 'Completed', 'Paused']).default('Ongoing'),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    cover: z.string().optional(),
    /** A full address, or a path on this site such as /watch/explorer/. */
    url: z.union([z.string().url(), z.string().regex(/^\/(?!\/)/)]).optional(),
    repo: z.string().url().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

/** Members' own posts. Personal views, published under the member's name, not task force positions. */
const notes = defineCollection({
  loader: md('notes'),
  schema: z.object({
    title: z.string(),
    owner: z.string(),
    summary: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    ...coverage,
  }).refine(needsCountry, needsCountryMsg),
});

/** Open seats: roles the task force is recruiting for. */
const seats = defineCollection({
  loader: md('seats'),
  schema: z.object({
    title: z.string(),
    group: groupId,
    commitment: z.string().default('Volunteer, a few hours a week'),
    open: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

const models = defineCollection({
  loader: md('models'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    /** Key of the simulation in src/models/registry.ts */
    engine: z.string(),
    disease: z.string(),
    status: trialStatus,
    confirmedBy: confirmation.optional(),
    version: z.string().default('0.1'),
    updated: z.coerce.date(),
    authors: z.array(z.string()).default([]),
    ...review,
    question: z.string(),
    assumptions: z.array(z.string()).default([]),
    limitations: z.array(z.string()).default([]),
    order: z.number().default(100),
  }).refine(confirmedNeedsBody, confirmedNeedsBodyMsg),
});

/**
 * Breakthroughs: methods the task force has built or improved, inside its software or research.
 * Each one credits the published model it starts from, says exactly what we changed, and shows the
 * evidence. Every one stays "On trial" until a body outside the task force has confirmed it.
 */
const breakthroughs = defineCollection({
  loader: md('breakthroughs'),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    /** The problem it solves, in one line a health worker would recognise. */
    problem: z.string(),
    status: trialStatus,
    confirmedBy: confirmation.optional(),
    product: z.object({ name: z.string(), url: z.string().url() }),
    /** The published models it starts from, credited by name and citation. */
    builtOn: z.array(z.object({ name: z.string(), citation: z.string(), url: z.string().url().optional() })).min(1),
    /** What we changed, one change per line. */
    changed: z.array(z.string()).min(1),
    /** Headline evidence: a figure and what it means. */
    evidence: z.array(z.object({ figure: z.string(), label: z.string(), detail: z.string().optional() })).default([]),
    /** Where the reader can check every claim: protocol, results, methods, code. */
    sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    updated: z.coerce.date(),
    authors: z.array(z.string()).default([]),
    ...review,
    order: z.number().default(100),
  }).refine(confirmedNeedsBody, confirmedNeedsBodyMsg),
});

const software = defineCollection({
  loader: md('software'),
  schema: z.object({
    name: z.string(),
    summary: z.string(),
    category: z.enum(['Disease surveillance', 'Disease management', 'Hospital records', 'Analytics']),
    stage: z.enum(['Concept', 'Prototype', 'Pilot', 'In use']),
    users: z.string(),
    features: z.array(z.string()).default([]),
    stack: z.array(z.string()).default([]),
    /** Where the product itself lives (its own website or app). We link out; we do not host products on this site. */
    home: z.string().url().optional(),
    repo: z.string().url().optional(),
    demo: z.string().url().optional(),
    /** Where a visitor can run the tool on their own data. */
    try: z.string().url().optional(),
    /** Why the tool is needed: what makes it urgent, and what is at stake. Shown at the top of its card. */
    urgent: z.string().optional(),
    important: z.string().optional(),
    needSource: z.object({ label: z.string(), url: z.string().url() }).optional(),
    updated: z.coerce.date().optional(),
    order: z.number().default(100),
  }),
});

/** Files and media: reports, datasets, slide decks, videos, images. */
const library = defineCollection({
  loader: md('library'),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    kind: z.enum(['Report', 'Dataset', 'Slides', 'Video', 'Image', 'Template', 'Code']),
    file: z.string().optional(),
    url: z.string().url().optional(),
    /** A page of this site to open in place of a file. Starts with "/", so that it also works below a sub-address. */
    page: z.string().regex(/^\/(?!\/)\S*$/, { message: 'Start with one "/", for example /data/' }).optional(),
    authors: z.array(z.string()).default([]),
    updated: z.coerce.date().optional(),
    licence: z.string().default('CC BY 4.0'),
  }),
});

/** Videos: our own explainers, hosted on YouTube and shown here in privacy-enhanced mode. */
const videos = defineCollection({
  loader: md('videos'),
  schema: z.object({
    title: z.string(),
    /** One or two sentences: what a viewer will understand after watching. */
    summary: z.string(),
    youtube: z.string().refine((s) => ytId(s) !== null, { message: 'Paste the link of a YouTube video, for example https://www.youtube.com/watch?v=… or https://youtu.be/…' }),
    series: z.enum(videoSeries.map((s) => s.id) as [string, ...string[]]),
    /** Which of our three areas the video is about: climate, infectious disease, chronic disease. */
    pillars: z.array(z.enum(pillars)).default([]),
    audience: z.enum(audiences).default('Everyone'),
    date: z.coerce.date(),
    minutes: z.number().positive().optional(),
    language: z.string().default('English'),
    /** Members who present the video (ids from the people collection). */
    presenters: z.array(z.string()).default([]),
    /** Optional own cover image; otherwise YouTube's thumbnail is shown. */
    poster: z.string().optional(),
    /** The evidence behind what the video says. */
    sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

/** Photos of our work in communities. Published only with the consent of everyone recognisable in them. */
const field = defineCollection({
  loader: md('field'),
  schema: z.object({
    title: z.string(),
    image: z.string(),
    /** What the photo shows, for readers who cannot see it. */
    alt: z.string().min(10),
    date: z.coerce.date(),
    place: z.string(),
    caption: z.string().optional(),
    credit: z.string().optional(),
    consent: z.boolean().default(false),
    draft: z.boolean().default(false),
  }).refine((d) => d.consent, { message: 'Publish a photo only when everyone recognisable in it has agreed, and no patient can be identified. Tick consent to confirm.', path: ['consent'] }),
});

/** Courses written by members and taught on iLearnZed. This site describes each course and links to it. */
const courses = defineCollection({
  loader: md('courses'),
  schema: z.object({
    title: z.string(),
    /** One or two sentences: what the course is and who it is for. */
    summary: z.string(),
    /** The course's own page on iLearnZed, where people sign up and learn. */
    link: z.string().url().optional(),
    status: z.enum(['Open', 'Coming soon']).default('Open'),
    level: z.enum(['Introductory', 'Intermediate', 'Advanced']).default('Introductory'),
    audience: z.enum(['Everyone', 'Students', 'Health workers', 'Researchers and partners']).default('Everyone'),
    pillars: z.array(z.enum(pillars)).default([]),
    hours: z.number().positive().optional(),
    format: z.string().default('Self-paced, online'),
    /** As it should read, for example "Free" or "K250". Leave empty if not yet set. */
    cost: z.string().optional(),
    certificate: z.boolean().default(false),
    /** What a learner will be able to do at the end, one line each. */
    outcomes: z.array(z.string()).default([]),
    instructors: z.array(z.string()).default([]),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    date: z.coerce.date(),
    order: z.number().default(100),
    draft: z.boolean().default(false),
  }).refine((d) => d.status !== 'Open' || Boolean(d.link), { message: 'An open course needs its iLearnZed link.', path: ['link'] }),
});

export const collections = { videos, field, courses, briefings, people, seats, models, breakthroughs, software, library, publications, programmes, projects, notes };
