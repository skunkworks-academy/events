import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCalendar } from '../lib/calendar.mjs';

// Synthetic fixtures are confined to tests; they are not catalogue entries.
const scheduled = {
  id: 'calendar-test',
  title: 'Calendar test session',
  description: 'A test of calendar interoperability.',
  organiser: 'Test organiser',
  location: 'Online',
  url: 'https://example.com/events/calendar-test',
  status: 'scheduled',
  startsAt: '2027-01-12T11:00:00+02:00',
  endsAt: '2027-01-12T12:30:00+02:00',
  updatedAt: '2026-12-03T10:00:00.000Z',
};
const unfold = calendar => calendar.replace(/\r\n[ \t]/g, '');

test('scheduled calendar preserves SAST instants, stable identity and deterministic update time', () => {
  const calendar = createCalendar(scheduled);
  const content = unfold(calendar);
  assert.equal(calendar, createCalendar({ ...scheduled }));
  assert.match(content, /\r\nDTSTART:20270112T090000Z\r\n/);
  assert.match(content, /\r\nDTEND:20270112T103000Z\r\n/);
  assert.match(content, /\r\nDTSTAMP:20261203T100000Z\r\n/);
  assert.match(content, /\r\nUID:calendar-test@events\.skunkworksacademy\.com\r\n/);
  assert.match(content, /\r\nURL:https:\/\/events\.skunkworksacademy\.com\/events\/calendar-test\/\r\n/);
  assert.match(content, /\r\nX-WR-CALNAME:Skunkworks Academy Events\r\n/);
  assert.match(content, /Hosted by Test organiser\./);
  assert.match(content, /Organiser information: https:\/\/example\.com\/events\/calendar-test/);
  assert.doesNotMatch(content, /\r\n(?:ORGANIZER|ATTENDEE|METHOD)[;:]/);
  assert.ok(calendar.endsWith('END:VCALENDAR\r\n'));
  assert.doesNotMatch(calendar.replace(/\r\n/g, ''), /[\r\n]/);
});

test('on-demand, archived and other non-scheduled entries do not invent calendar times', () => {
  for (const status of ['on-demand', 'archived', undefined]) {
    assert.equal(createCalendar({ ...scheduled, status, startsAt: undefined, endsAt: undefined }), null);
  }
});

test('calendar TEXT prevents property injection and long Unicode lines fold by UTF-8 bytes', () => {
  const event = {
    ...scheduled,
    title: 'AI, cloud; C:\\Training\r\nBEGIN:VALARM',
    description: 'Café 🌍 '.repeat(40) + '\nLine two; with, punctuation\\.',
    organiser: 'Example, Inc.; Training',
    location: 'Room 1, North; Johannesburg',
  };
  const calendar = createCalendar(event);
  const content = unfold(calendar);
  assert.match(content, /SUMMARY:AI\\, cloud\\; C:\\\\Training\\nBEGIN:VALARM\r\n/);
  assert.match(content, /LOCATION:Room 1\\, North\\; Johannesburg\r\n/);
  assert.match(content, /Café 🌍 /);
  assert.match(content, /\\nLine two\\; with\\, punctuation\\\\\./);
  assert.doesNotMatch(content, /\r\nBEGIN:VALARM/);
  assert.ok(calendar.includes('\r\n '), 'Long properties must be folded');
  for (const line of calendar.split('\r\n')) {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, `Overlong physical line: ${Buffer.byteLength(line, 'utf8')}`);
    assert.equal(Buffer.from(line, 'utf8').toString('utf8'), line, 'Folding must preserve Unicode');
  }
});

test('invalid dates, floating times, unsupported offsets and nonpositive durations fail closed', () => {
  for (const startsAt of [
    '2027-02-29T11:00:00+02:00', '2027-02-30T11:00:00+02:00',
    '2027-01-12T24:00:00+02:00', '2027-01-12T11:60:00+02:00',
    '2027-01-12T11:00:60+02:00', '2027-01-12T11:00:00',
    '2027-01-12T11:00:00+02:60', '2027-01-12T11:00:00+15:00',
    '2027-01-12T11:00:00-00:00', '2027-01-12T11:00:00.123Z',
    '2027-01-12', 'invalid',
  ]) assert.throws(() => createCalendar({ ...scheduled, startsAt }), { name: /^(?:TypeError|RangeError)$/ });
  for (const endsAt of [scheduled.startsAt, '2027-01-12T08:59:59Z']) {
    assert.throws(() => createCalendar({ ...scheduled, endsAt }), /endsAt must be after startsAt/);
  }
  assert.throws(() => createCalendar({ ...scheduled, updatedAt: '2026-12-03' }), /updatedAt/);
  assert.match(createCalendar({ ...scheduled, startsAt: '2028-02-29T11:00:00+02:00', endsAt: '2028-02-29T12:00:00+02:00' }), /DTSTART:20280229T090000Z/);
});

test('unsafe IDs, controls and unsafe URL origins cannot escape calendar properties', () => {
  for (const url of ['http://example.com/', 'javascript:alert(1)', 'https://user:secret@example.com/', 'https://example.com/\r\nBEGIN:VALARM', 'https://example.com/%0D%0A', 'https://example.com/\\x']) {
    assert.throws(() => createCalendar({ ...scheduled, url }), /url/);
  }
  for (const siteOrigin of ['https://example.com/path', 'https://example.com/?query=1', 'https://example.com/#fragment']) {
    assert.throws(() => createCalendar(scheduled, { siteOrigin }), /siteOrigin/);
  }
  for (const id of ['../test', 'Test', 'event\r\nBEGIN:VALARM', '']) {
    assert.throws(() => createCalendar({ ...scheduled, id }), /id/);
  }
  assert.throws(() => createCalendar({ ...scheduled, title: 'Null\u0000character' }), /control/);
  assert.throws(() => createCalendar({ ...scheduled, title: '\ud800' }), /well-formed/);
});
