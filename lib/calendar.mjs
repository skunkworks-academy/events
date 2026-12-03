// iCalendar content lines and TEXT escaping follow RFC 5545 §§3.1 and 3.3.11.
// UTC timestamps avoid floating-time interpretation in Outlook and other clients.
const SITE_ORIGIN = 'https://events.skunkworksacademy.com';
const encoder = new TextEncoder();

function textValue(value, name, { optional = false } = {}) {
  if (optional && value === undefined) return '';
  if (typeof value !== 'string' || !value.isWellFormed() ||
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) {
    throw new TypeError(`${name} must be well-formed text without control characters`);
  }
  return value;
}

function escapeText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;').replace(/,/g, '\\,');
}

function httpsUrl(value, name) {
  if (typeof value !== 'string' || /[\s\\\u0000-\u001f\u007f]/u.test(value) ||
      /%(?:00|0a|0d)/i.test(value) || !value.startsWith('https://')) {
    throw new TypeError(`${name} must be an absolute HTTPS URL without whitespace or controls`);
  }
  let url;
  try { url = new URL(value); } catch { throw new TypeError(`${name} must be a valid HTTPS URL`); }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
    throw new TypeError(`${name} must be an HTTPS URL without credentials`);
  }
  return url;
}

function timestamp(value, name) {
  // Whole seconds are the finest precision representable by RFC 5545 DATE-TIME.
  // All-zero fractional seconds are accepted, but meaningful precision is never discarded.
  const match = typeof value === 'string' && value.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.0+)?(Z|([+-])(\d{2}):(\d{2}))$/u,
  );
  if (!match) throw new TypeError(`${name} must be an ISO date-time with an explicit timezone and whole seconds`);
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, sign, zoneHourText, zoneMinuteText] = match;
  const [year, month, day, hour, minute, second] = [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number);
  const zoneHour = Number(zoneHourText || 0);
  const zoneMinute = Number(zoneMinuteText || 0);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1] ||
      hour > 23 || minute > 59 || second > 59 || zoneHour > 14 || zoneMinute > 59 ||
      (zoneHour === 14 && zoneMinute !== 0) || zone === '-00:00') {
    throw new RangeError(`${name} contains an invalid date, time or timezone offset`);
  }
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  const offset = (zoneHour * 60 + zoneMinute) * (sign === '-' ? -1 : 1);
  const milliseconds = date.getTime() - offset * 60_000;
  const utc = new Date(milliseconds);
  if (utc.getUTCFullYear() < 1 || utc.getUTCFullYear() > 9999) {
    throw new RangeError(`${name} is outside the supported calendar year range`);
  }
  return { milliseconds, value: utc.toISOString().replace(/[-:]/g, '').replace('.000Z', 'Z') };
}

function foldLine(line) {
  // Iterate Unicode code points, never UTF-16 units, so folding cannot split UTF-8.
  // The continuation space counts towards the next physical line's 75 octets.
  const lines = [];
  let current = '';
  let length = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (length + size > 75) {
      lines.push(current);
      current = ' ';
      length = 1;
    }
    current += character;
    length += size;
  }
  lines.push(current);
  return lines.join('\r\n');
}

/**
 * Build a deterministic, downloadable VEVENT for a confirmed scheduled event.
 * Returns null for any non-scheduled event, including on-demand and archived items.
 * The organiser's supplied display name goes in DESCRIPTION: no attendee address,
 * organiser mailbox, meeting invitation or calendar account integration is invented.
 */
export function createCalendar(event, { siteOrigin = SITE_ORIGIN } = {}) {
  if (!event || typeof event !== 'object') throw new TypeError('An event object is required');
  if (event.status !== 'scheduled') return null;
  if (typeof event.id !== 'string' || event.id.length > 128 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(event.id)) {
    throw new TypeError('Event id must be a lowercase URL-safe slug');
  }
  const title = textValue(event.title, 'title');
  const description = textValue(event.description, 'description');
  const organiser = textValue(event.organiser, 'organiser');
  const location = textValue(event.location, 'location', { optional: true });
  if (!title.trim() || !organiser.trim()) throw new TypeError('Title and organiser must not be empty');
  const organiserUrl = httpsUrl(event.url, 'url');
  const origin = httpsUrl(siteOrigin, 'siteOrigin');
  if (origin.pathname !== '/' || origin.search || origin.hash) {
    throw new TypeError('siteOrigin must contain only an HTTPS origin');
  }
  const start = timestamp(event.startsAt, 'startsAt');
  const end = timestamp(event.endsAt, 'endsAt');
  const updated = timestamp(event.updatedAt, 'updatedAt');
  if (end.milliseconds <= start.milliseconds) throw new RangeError('endsAt must be after startsAt');
  const eventUrl = `${origin.origin}/events/${event.id}/`;
  const details = `${description}\n\nHosted by ${organiser}.\nOrganiser information: ${organiserUrl.href}`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Skunkworks Academy//Events//EN',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Skunkworks Academy Events',
    'BEGIN:VEVENT',
    `UID:${event.id}@events.skunkworksacademy.com`,
    `DTSTAMP:${updated.value}`,
    `LAST-MODIFIED:${updated.value}`,
    `DTSTART:${start.value}`,
    `DTEND:${end.value}`,
    `SUMMARY:${escapeText(title)}`,
    `DESCRIPTION:${escapeText(details)}`,
    ...(location ? [`LOCATION:${escapeText(location)}`] : []),
    `URL:${eventUrl}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}
