import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { validateCatalogue, eventStatus, eventStructuredData, escapeHtml, safeUrl } from '../lib/events.mjs';

const catalogue = JSON.parse(await readFile(new URL('../data/events.json', import.meta.url), 'utf8'));
const changed = changes => ({ ...structuredClone(catalogue), events: [{ ...structuredClone(catalogue.events[0]), ...changes }] });

test('published on-demand item has a verified source and no invented live date or calendar', () => {
  assert.equal(validateCatalogue(catalogue), catalogue);
  const event = catalogue.events[0];
  assert.equal(event.status, 'on-demand');
  assert.equal(event.url, 'https://www.commvault.com/shift');
  assert.equal(eventStructuredData(event)['@type'], 'WebPage');
  assert.ok(!('startDate' in eventStructuredData(event)));
  assert.throws(() => validateCatalogue(changed({ startsAt: '2027-01-01T10:00:00Z' })), /Non-scheduled/);
});

test('catalogue rejects unsafe links, invalid dates, duplicate IDs and path traversal', () => {
  for (const url of ['javascript:alert(1)', 'http://example.com', 'https:example.com', 'https://example.com/%0d%0a', 'https://user:password@example.com', 'https://example.com/\nattack']) assert.throws(() => safeUrl(url));
  for (const data of [changed({ id: '../index' }), changed({ artwork: '../private' }), changed({ verifiedAt: '2026-02-30' }), changed({ updatedAt: '2026-02-30T00:00:00Z' }), changed({ status: 'register-now' })]) assert.throws(() => validateCatalogue(data));
  const duplicate = structuredClone(catalogue); duplicate.events.push(duplicate.events[0]);
  assert.throws(() => validateCatalogue(duplicate), /duplicate/);
});

test('hybrid and physical event metadata requires a place and keeps the attendance mode', () => {
  assert.throws(() => validateCatalogue(changed({ format: 'Hybrid' })), /location/);
  assert.throws(() => validateCatalogue(changed({ format: 'Unknown' })), /format/);
  const hybrid = changed({ status: 'scheduled', format: 'Hybrid', location: 'Johannesburg', startsAt: '2027-01-02T10:00:00+02:00', endsAt: '2027-01-02T11:00:00+02:00' });
  validateCatalogue(hybrid);
  const schema = eventStructuredData(hybrid.events[0]);
  assert.equal(schema.eventAttendanceMode, 'https://schema.org/MixedEventAttendanceMode');
  assert.deepEqual(schema.location.map(item => item['@type']), ['Place', 'VirtualLocation']);
});

test('text is escaped before embedding in HTML; HTTPS punctuation remains plain text', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)"> &'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp;');
  assert.equal(safeUrl('https://www.commvault.com/shift'), 'https://www.commvault.com/shift');
});

test('dated sessions classify at their end boundary; on-demand remains on demand', () => {
  const event = { status: 'scheduled', endsAt: '2027-01-02T10:00:00+02:00' };
  assert.equal(eventStatus(event, Date.parse('2027-01-02T07:59:59Z')), 'upcoming');
  assert.equal(eventStatus(event, Date.parse('2027-01-02T08:00:00Z')), 'archived');
  assert.equal(eventStatus(catalogue.events[0], Date.parse('2030-01-01T00:00:00Z')), 'on-demand');
});
