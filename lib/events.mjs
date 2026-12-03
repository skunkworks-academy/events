import { createCalendar } from './calendar.mjs';

export const SITE_ORIGIN = 'https://events.skunkworksacademy.com';
const statuses = new Set(['scheduled', 'on-demand', 'archived']);
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function safeUrl(value) {
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\\\u0000-\u0020\u007f]|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) throw new Error('Expected a safe HTTPS URL');
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Expected a safe HTTPS URL');
  return value;
}

function text(value, label, max = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) throw new Error(`Invalid ${label}`);
}

function date(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`Invalid ${label}`);
}

export function validateCatalogue(catalogue) {
  if (!catalogue || !Array.isArray(catalogue.events) || catalogue.events.length > 1000) throw new Error('Expected an events catalogue');
  date(catalogue.reviewedAt, 'reviewedAt');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(catalogue.asOf || '') || !Number.isFinite(Date.parse(catalogue.asOf)) || new Date(catalogue.asOf).toISOString().replace('.000Z', 'Z') !== catalogue.asOf || catalogue.asOf.slice(0, 10) !== catalogue.reviewedAt) throw new Error('Invalid catalogue asOf timestamp');
  const ids = new Set();
  for (const event of catalogue.events) {
    if (!event || !slug.test(event.id || '') || ids.has(event.id)) throw new Error('Invalid or duplicate event ID');
    ids.add(event.id);
    for (const key of ['title', 'description', 'organiser', 'format', 'type']) text(event[key], key);
    for (const key of ['tagline', 'audience', 'location', 'ctaLabel']) if (event[key] !== undefined) text(event[key], key);
    if (!['Online', 'In person', 'Hybrid'].includes(event.format)) throw new Error('Unsupported event format');
    if (event.format !== 'Online') text(event.location, 'physical location');
    if (!statuses.has(event.status)) throw new Error(`Invalid status: ${event.id}`);
    safeUrl(event.url); safeUrl(event.sourceUrl);
    date(event.verifiedAt, 'verifiedAt');
    if (event.verifiedAt > catalogue.reviewedAt) throw new Error('Event verification is later than catalogue review');
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(event.updatedAt || '') || !Number.isFinite(Date.parse(event.updatedAt)) || new Date(event.updatedAt).toISOString().replace('.000Z', 'Z') !== event.updatedAt) throw new Error('Invalid updatedAt');
    if (!Array.isArray(event.topics) || event.topics.length < 1 || event.topics.length > 20 || new Set(event.topics).size !== event.topics.length) throw new Error('Invalid topics');
    event.topics.forEach(topic => text(topic, 'topic', 100));
    if (event.tracks !== undefined) {
      if (!Array.isArray(event.tracks) || event.tracks.length > 30) throw new Error('Invalid tracks');
      event.tracks.forEach(track => { text(track.title, 'track title', 150); text(track.description, 'track description'); });
    }
    if (event.artwork !== undefined) {
      if (!slug.test(event.artwork)) throw new Error('Invalid artwork basename');
      text(event.imageAlt, 'image alternative text', 99);
    }
    if (event.status === 'scheduled') createCalendar(event);
    else if (event.startsAt || event.endsAt) throw new Error('Non-scheduled events must not imply a live booking time');
  }
  return catalogue;
}

export function eventStatus(event, now = Date.now()) {
  if (event.status === 'scheduled') return Date.parse(event.endsAt) <= now ? 'archived' : 'upcoming';
  return event.status;
}

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function eventCaption(event) {
  const availability = event.status === 'on-demand' ? ' — now available on demand' : '';
  return `Skunkworks is sharing ${event.title} with our team and network${availability}.\n\n${event.tagline || event.title}\n\nExplore ${event.topics.join(', ')}.\n\nView the event:\n${SITE_ORIGIN}/events/${event.id}/\n\nOrganiser’s sessions:\n${event.url}\n\n#Skunkworks #ContinuousLearning`;
}

export function eventStructuredData(event) {
  const url = `${SITE_ORIGIN}/events/${event.id}/`;
  const common = { '@context': 'https://schema.org', name: event.title, description: event.description, url };
  if (event.status !== 'scheduled') return { ...common, '@type': 'WebPage', dateModified: event.updatedAt, about: { '@type': 'Thing', name: event.title }, publisher: { '@type': 'Organization', name: 'Skunkworks Academy', url: 'https://www.skunkworksacademy.com/' } };
  const virtual = { '@type': 'VirtualLocation', url: event.url };
  const physical = { '@type': 'Place', name: event.location };
  const modes = { Online: 'OnlineEventAttendanceMode', 'In person': 'OfflineEventAttendanceMode', Hybrid: 'MixedEventAttendanceMode' };
  return { ...common, '@type': 'Event', startDate: event.startsAt, endDate: event.endsAt, eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: `https://schema.org/${modes[event.format]}`, location: event.format === 'Online' ? virtual : event.format === 'Hybrid' ? [physical, virtual] : physical, organizer: { '@type': 'Organization', name: event.organiser, url: event.url } };
}
