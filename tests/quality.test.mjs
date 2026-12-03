import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createPreviewServer } from '../scripts/serve.mjs';
import { assertRenderedText } from './rendering.mjs';

const origin = 'https://events.skunkworksacademy.com';
const detailPath = '/events/commvault-shift-2026/';
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const detail = await readFile(new URL('../events/commvault-shift-2026/index.html', import.meta.url), 'utf8');
const tag = (source, element, id) => (source.match(new RegExp('<' + element + '\\b[^>]*>', 'g')) || []).find(value => value.includes('id="' + id + '"')) || '';

test('both pages load one canonical Academy shell and leave identity rollout opt-ins absent', () => {
  for (const source of [html, detail]) {
    const loaders = [...source.matchAll(/<script\b[^>]*src="([^"]*academy-navigation\.js[^"]*)"[^>]*>/g)];
    assert.equal(loaders.length, 1, 'Use the canonical loader once per document');
    assert.ok(loaders[0][1].startsWith('https://skunkworksacademy.com/assets/academy-navigation.js?'));
    assert.doesNotMatch(source, /<meta\b[^>]*name="swa-(?:identity-shell-session|public-return-context)"/i);
    assert.match(source, /data-swa-theme-scope="isolated"/);
    assert.match(source, /data-swa-contrast="preserve"/);
    assert.match(source, /data-sk-preserve-header/);
    assert.match(source, /data-sk-preserve-footer/);
    assert.equal((source.match(/<a\b[^>]*class="[^"]*\bskip-link\b[^"]*"[^>]*>/g) || []).length, 1, 'Static skip link must carry the shared-shell reuse class');
    assert.match(source, /href="https:\/\/(?:www\.)?skunkworksacademy\.com\/courses\/?"/);
    assert.match(source, /href="https:\/\/portal\.skunkworksacademy\.com\/"/);
  }
});

test('catalogue has a usable static event link and enhances controls only after JavaScript initialises', () => {
  assert.match(tag(html, 'form', 'event-filters'), /\bhidden\b/);
  assert.ok(tag(html, 'input', 'event-search'));
  assert.ok(tag(html, 'select', 'event-status'));
  assert.ok(tag(html, 'select', 'event-topic'));
  assert.match(tag(html, '(?:div|p)', 'results-summary'), /role="status"/);
  assert.match(tag(html, '(?:div|p)', 'results-summary'), /aria-live="polite"/);
  assert.match(html, /<article\b[^>]*data-event-card/);
  assert.ok(html.includes('href="' + detailPath + '"'));
  assert.doesNotMatch(html, /Recording availability is not confirmed|18 November 2026|11:00 SAST/);
});

test('on-demand detail advertises the verified destination without a fabricated calendar or registration', () => {
  assert.match(detail, /Watch SHIFT on demand/);
  assert.match(detail, /href="https:\/\/www\.commvault\.com\/shift"/);
  assert.doesNotMatch(detail, /href="[^"]*\.ics(?:[?#][^"]*)?"|<time\b|shift-virtual|Recording availability is not confirmed/);
  assert.doesNotMatch(detail, /<input\b[^>]*type="(?:email|tel|password)"/i);
  assert.match(tag(detail, 'textarea', 'share-text'), /\breadonly\b/);
  assert.ok(tag(detail, 'button', 'copy-share'));
  assert.ok(tag(detail, 'button', 'select-share'));
  for (const extension of ['png', 'svg']) {
    const link = (detail.match(/<a\b[^>]*>/g) || []).find(value => value.includes('commvault-shift-skunkworks-social.' + extension));
    assert.ok(link && /\bdownload\b/.test(link), 'Downloadable ' + extension + ' artwork');
  }
});

test('published pages retain landmarks, local anchor targets, SEO and the existing hostname', async () => {
  for (const [source, path] of [[html, '/'], [detail, detailPath]]) {
    assert.equal((source.match(/<main\b/g) || []).length, 1);
    assert.equal((source.match(/<h1\b/g) || []).length, 1);
    assert.match(tag(source, 'main', 'main'), /tabindex="-1"/);
    assert.match(source, /<html lang="en-ZA"/);
    assert.match(source, /<meta name="description" content="[^"]+">/);
    assert.ok(source.includes('rel="canonical" href="' + origin + path + '"'));
    assert.doesNotMatch(source, /\bon[a-z]+\s*=/i, 'Keep executable code in external scripts');
    const ids = [...source.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, 'IDs must be unique');
    for (const [, id] of source.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), 'Missing target ' + id);
    for (const [, alt] of source.matchAll(/<img\b[^>]*alt="([^"]*)"/g)) assert.ok(alt.length < 100, 'Keep image alternatives concise');
    for (const [, json] of source.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      const structured = JSON.parse(json);
      assert.ok(structured['@context'], 'Structured data must declare its vocabulary');
      assert.doesNotMatch(json, /"startDate"|"endDate"/, 'On-demand content must not invent scheduled event metadata');
    }
  }
  assert.match(tag(html, 'section', 'events'), /tabindex="-1"/);
  assert.equal((await readFile(new URL('../CNAME', import.meta.url), 'utf8')).trim(), 'events.skunkworksacademy.com');
});

const visible = { canvasWidth: 98, headingWidth: 280, headingHeight: 82, headingText: 'Learn. Connect.\nBuild what’s next.', bodyTextLength: 600 };

test('rendering gate rejects the observed zero-font false pass', () => {
  for (const canvasWidth of [0, -1, NaN, undefined]) {
    assert.throws(() => assertRenderedText({ ...visible, canvasWidth }), { code: 'RENDERING_UNAVAILABLE' });
  }
  assert.doesNotThrow(() => assertRenderedText(visible));
});

test('rendering gate rejects collapsed text and checks the correct heading for each route', () => {
  for (const change of [{ headingHeight: 0 }, { headingWidth: 0 }, { headingText: '' }, { bodyTextLength: 0 }]) {
    assert.throws(() => assertRenderedText({ ...visible, ...change }));
  }
  assert.doesNotThrow(() => assertRenderedText({ ...visible, headingText: 'Commvault SHIFT 2026' }, { expectedHeading: /Commvault SHIFT/ }));
  assert.throws(() => assertRenderedText(visible, { expectedHeading: /Commvault SHIFT/ }));
});

test('preview serves public routes and evidence assets while refusing source files, traversal and writes', async t => {
  const server = createPreviewServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/', '/index.html', detailPath, '/tokens.css', '/events.css', '/assets/events.js', '/assets/commvault-shift-skunkworks-social.png']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((await response.arrayBuffer()).byteLength > 100, path);
  }
  for (const path of ['/package.json', '/.git/config', '/scripts/serve.mjs', '/lib/calendar.mjs', '/data/events.json', '/tests/browser.mjs', '/tests/fixtures/academy-shell/manifest.json', '/assets/../package.json', '/assets/%2e%2e/package.json', '/%']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  const write = await fetch(base, { method: 'POST', body: 'example' });
  assert.equal(write.status, 405);
  assert.equal(write.headers.get('allow'), 'GET, HEAD');
  const head = await fetch(base, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

