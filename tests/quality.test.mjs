import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { createPreviewServer } from '../scripts/serve.mjs';
import { assertRenderedText } from './rendering.mjs';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('catalogue discovery uses the working canonical Academy destination', () => {
  assert.match(html, /href="https:\/\/www\.skunkworksacademy\.com\/courses">Course catalogue<\/a>/);
  assert.doesNotMatch(html, /catalog\.skunkworksacademy\.com/);
  assert.match(html, /href="https:\/\/portal\.skunkworksacademy\.com\/"/);
});

test('the supplied event remains a dated archive without registration collection', () => {
  assert.match(html, /<h2[^>]*>Event archive<\/h2>/);
  assert.match(html, /PAST EVENT/);
  const times = [...html.matchAll(/<time\b[^>]*datetime="([^"]+)"/g)];
  assert.equal(times.length, 1);
  assert.ok(Number.isFinite(Date.parse(times[0][1])) && Date.parse(times[0][1]) < Date.now());
  assert.doesNotMatch(html, /<(?:form|input|textarea|select|script)\b|\bon[a-z]+\s*=/i);
});

test('landmarks, local anchors, metadata and the existing hostname are preserved', async () => {
  assert.equal((html.match(/<main\b/g) || []).length, 1);
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /<main\b[^>]*id="main"[^>]*tabindex="-1"/);
  assert.match(html, /<section\b[^>]*id="events"[^>]*tabindex="-1"/);
  assert.match(html, /<html lang="en-ZA">/);
  assert.match(html, /<meta name="description" content="[^"]+">/);
  assert.match(html, /rel="canonical" href="https:\/\/events\.skunkworksacademy\.com\/"/);
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), `Missing target ${id}`);
  assert.equal((await readFile(new URL('../CNAME', import.meta.url), 'utf8')).trim(), 'events.skunkworksacademy.com');
});

const visible = { canvasWidth: 98, headingWidth: 280, headingHeight: 82, headingText: 'Learn. Connect.\nBuild what’s next.', bodyTextLength: 600 };

test('the rendering gate rejects the observed zero-font false pass', () => {
  for (const canvasWidth of [0, -1, NaN, undefined]) {
    assert.throws(() => assertRenderedText({ ...visible, canvasWidth }), { code: 'RENDERING_UNAVAILABLE' });
  }
  assert.doesNotThrow(() => assertRenderedText(visible));
});

test('the rendering gate rejects missing, hidden or collapsed page text', () => {
  for (const change of [{ headingHeight: 0 }, { headingWidth: 0 }, { headingText: '' }, { bodyTextLength: 0 }]) {
    assert.throws(() => assertRenderedText({ ...visible, ...change }));
  }
});

test('the preview serves only public page assets and rejects write requests', async t => {
  const server = createPreviewServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const path of ['/', '/index.html', '/tokens.css', '/events.css']) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok((await response.text()).length > 100);
  }
  for (const path of ['/package.json', '/.git/config', '/scripts/serve.mjs', '/tests/browser.mjs', '/%2e%2e/package.json', '/%']) {
    assert.equal((await fetch(base + path)).status, 404, path);
  }
  const write = await fetch(base, { method: 'POST', body: 'example' });
  assert.equal(write.status, 405);
  assert.equal(write.headers.get('allow'), 'GET, HEAD');
  const head = await fetch(base, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});
