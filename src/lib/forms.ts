/**
 * The forms of the site, defined once. /contact/ shows them all; each also stands on the page it
 * belongs to. Keep them short: every extra question costs a message.
 *
 * A list whose first choice would already be an answer is `required`: ContactForm then starts it with
 * "Choose one", which cannot be sent. So nobody reports an active outbreak by leaving a list alone.
 */
import { getCollection } from 'astro:content';

export interface Field {
  name: string; label: string; type?: 'text' | 'email' | 'textarea' | 'select'; options?: string[]; hint?: string;
  required?: boolean; half?: boolean;
  /** Filled in with the page of this site the reader came from. */
  from?: boolean;
}
export interface FormDef { subject: string; fields: Field[] }

const name: Field = { name: 'name', label: 'Your name', required: true, half: true };
const email: Field = { name: 'email', label: 'Email', type: 'email', required: true, half: true };
const country: Field = { name: 'country', label: 'Country', required: true, half: true };

/** What ministries and institutes can ask for. The cards on /advisory/ have the same names. */
const helpAreas = ['Outbreak analytics', 'Scenario modelling', 'Surveillance review', 'Preparedness planning', 'Digital health', 'Training'];

export const help: FormDef = {
  subject: 'Consultation request: Africa Public Health Task Force',
  fields: [
    name, email, { name: 'organisation', label: 'Organisation', required: true, half: true }, country,
    { name: 'area', label: 'Area', type: 'select', required: true, options: [...helpAreas, 'Something else'] },
    { name: 'urgency', label: 'How soon do you need help?', type: 'select', required: true, options: ['This week (active outbreak)', 'This month', 'This quarter', 'Exploring'] },
    { name: 'question', label: 'The question or problem', type: 'textarea', required: true },
  ],
};
/** The ways to work with us. The cards on /partners/ have the same names. */
const ways = ['Fund a programme', 'Host a partner trial', 'Co-produce videos and courses', 'Bring us to a community', 'Commission advice', 'Give in kind'];

export const partner: FormDef = {
  subject: 'Partnership enquiry: Africa Public Health Task Force',
  fields: [
    name, email, { name: 'organisation', label: 'Organisation', half: true },
    { name: 'kind', label: 'You are', type: 'select', required: true, half: true, options: ['A foundation or funder', 'An NGO', 'A ministry or public health institute', 'A university', 'A company', 'An individual donor', 'Something else'] },
    { name: 'interest', label: 'Interested in', type: 'select', required: true, options: [...ways, 'Not sure yet'] },
    { name: 'message', label: 'What you have in mind', type: 'textarea', required: true },
  ],
};
export const tryIt = (titles: string[]): FormDef => ({
  subject: 'Breakthroughs: access or setup',
  fields: [
    name, { name: 'organisation', label: 'Organisation and country', half: true, required: true }, email,
    { name: 'need', label: 'What do you need?', type: 'select', required: true, options: ['Access to a model', 'Help with setup', 'Join a partner trial', 'Something else'], half: true },
    { name: 'model', label: 'Which model or method?', type: 'select', required: true, options: [...titles, 'Not sure yet'] },
    { name: 'message', label: 'Tell us about your setting and what you hope to do', type: 'textarea', required: true },
  ],
});
export async function join(): Promise<FormDef> {
  const seats = (await getCollection('seats', (s) => s.data.open)).sort((a, b) => a.data.order - b.data.order);
  return {
    subject: 'Joining the Africa Public Health Task Force',
    fields: [
      { ...name, label: 'Full name' }, email,
      { name: 'discipline', label: 'Profession or discipline', required: true, half: true, hint: 'For example physician, field epidemiologist, software engineer' }, country,
      { name: 'seat', label: 'Seat you are interested in', type: 'select', options: ['Not sure yet', ...seats.map((s) => s.data.title)] },
      { name: 'organisation', label: 'Where you work or study' },
      { name: 'about', label: 'What you would like to contribute', type: 'textarea', required: true, hint: 'A few sentences is enough. Link a CV, profile or publication if you like.' },
    ],
  };
}
export const mistake: FormDef = {
  subject: 'A mistake on the APHTF site',
  fields: [
    { name: 'page', label: 'Which page?', hint: 'Its address, or its name', required: true, from: true },
    { name: 'wrong', label: 'What looks wrong?', type: 'textarea', required: true },
    { name: 'right', label: 'What should it say, and where did you see that?', type: 'textarea', hint: 'A link or a document helps us check it faster. Leave it empty if you only have a doubt.' },
    { ...name, label: 'Your name', required: false }, { ...email, label: 'Email, if you would like a reply', required: false },
  ],
};
export const other: FormDef = {
  subject: 'A question for the Africa Public Health Task Force',
  fields: [name, email, { name: 'deadline', label: 'Your deadline, if you have one', hint: 'For journalists: say so and we will try to meet it' }, { name: 'message', label: 'Your message', type: 'textarea', required: true }],
};
