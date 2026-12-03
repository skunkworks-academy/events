import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createPreviewServer } from '../scripts/serve.mjs';
import { assertRenderedText } from './rendering.mjs';

const require = createRequire(import.meta.url);
const output = fileURLToPath(new URL('../test-results/', import.meta.url));
const detailPath = '/events/commvault-shift-2026/';
const canonicalHosts = new Set(['skunkworksacademy.com', 'www.skunkworksacademy.com']);
const results = [];
const accessibility = [];
const server = createPreviewServer();
let browser;
let browserVersion;
let base;
await mkdir(output, { recursive: true });

// Real shared shell snapshots execute in these tests. The fixture manifest
// records their immutable sources. Google Fonts CSS is empty so the approved
// system-font fallback is tested without a third-party network dependency.
async function prepareContext({ width = 390, theme = 'light', javaScriptEnabled = true, shell = 'ready', blockedStorage = false, clipboard = 'success' } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme, javaScriptEnabled });
  const unexpected = [];
  const pageErrors = [];
  let releaseShell;
  const shellGate = new Promise(resolve => { releaseShell = resolve; });
  if (shell !== 'delayed') releaseShell();
  if (javaScriptEnabled) {
    await context.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
    await context.addInitScript(({ block, clipboardResult }) => {
      if (block) {
        for (const name of ['localStorage', 'sessionStorage']) {
          Object.defineProperty(window, name, { configurable: true, get() { throw new DOMException('Storage disabled for acceptance test', 'SecurityError'); } });
        }
      }
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { async writeText(text) {
          if (clipboardResult === 'reject') throw new DOMException('Clipboard denied for acceptance test', 'NotAllowedError');
          window.__eventsCopiedText = text;
        } },
      });
    }, { block: blockedStorage, clipboardResult: clipboard });
  }
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const isLoader = /\/assets\/academy-navigation\.js$/.test(url.pathname);
    if (isLoader && shell === 'failed') return route.abort('failed');
    if (isLoader && shell === 'delayed') await shellGate;
    if (request.method() !== 'GET') {
      unexpected.push('Unexpected method: ' + request.method() + ' ' + request.url());
      return route.abort();
    }
    if (url.origin === base) return route.continue();
    if (url.hostname === 'fonts.googleapis.com') {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '/* Deterministic system-font acceptance mode. */' });
    }
    if (canonicalHosts.has(url.hostname) && /^\/(?:assets|images)\//.test(url.pathname)) {
      const response = await fetch(base + url.pathname);
      if (response.status !== 200) unexpected.push('Missing canonical snapshot: ' + url.pathname);
      return route.fulfill({
        status: response.status,
        contentType: response.headers.get('content-type') || 'application/octet-stream',
        body: Buffer.from(await response.arrayBuffer()),
      });
    }
    unexpected.push('Unexpected external request: ' + request.url());
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('requestfailed', request => {
    const intentional = shell === 'failed' && /\/assets\/academy-navigation\.js(?:\?|$)/.test(request.url());
    if (!intentional && request.failure()?.errorText !== 'net::ERR_ABORTED') unexpected.push('Request failed: ' + request.url() + ' ' + request.failure()?.errorText);
  });
  page.on('response', response => {
    if (response.status() >= 400 && new URL(response.url()).pathname !== '/favicon.ico') unexpected.push('HTTP ' + response.status() + ': ' + response.url());
  });
  return { context, page, unexpected, pageErrors, releaseShell };
}

async function renderedPage(page, path) {
  await page.evaluate(() => document.fonts.ready);
  const metrics = await page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d');
    context.font = '20px sans-serif';
    const heading = document.querySelector('h1');
    const bounds = heading.getBoundingClientRect();
    return {
      canvasWidth: context.measureText('Skunkworks Academy').width,
      headingWidth: bounds.width, headingHeight: bounds.height,
      headingText: heading.innerText, bodyTextLength: document.body.innerText.length,
    };
  });
  assertRenderedText(metrics, { expectedHeading: path === detailPath ? /Commvault SHIFT/ : /Learn\. Connect\./ });
  return metrics;
}

async function checkLayout(page, theme) {
  // Exercise lazy artwork as a visitor scrolls through the page; an off-screen
  // lazy image is not a missing asset merely because it has not been requested.
  for (const image of await page.locator('img[loading="lazy"]').all()) await image.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
  await page.evaluate(() => scrollTo(0, 0));
  const state = await page.evaluate(() => ({
    width: innerWidth, contentWidth: document.documentElement.scrollWidth,
    background: getComputedStyle(document.body).backgroundColor,
    headings: document.querySelectorAll('h1').length,
    mains: document.querySelectorAll('main').length,
  }));
  assert.ok(state.contentWidth <= state.width + 1, 'Horizontal overflow: ' + JSON.stringify(state));
  assert.equal(state.background, theme === 'light' ? 'rgb(247, 249, 252)' : 'rgb(17, 17, 17)');
  assert.equal(state.headings, 1);
  assert.equal(state.mains, 1);
  return state;
}

async function checkCanonicalShell(page) {
  await page.locator('.swa-global-nav').waitFor({ state: 'visible' });
  await page.locator('.swa-global-footer').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.swa-global-nav').count(), 1);
  assert.equal(await page.locator('.swa-global-footer').count(), 1);
  assert.equal(await page.locator('[data-sk-preserve-header]').isVisible(), false);
  assert.equal(await page.locator('[data-sk-preserve-footer]').isVisible(), false);
  assert.equal(await page.getByRole('link', { name: /^Skip to (?:main )?content$/i, includeHidden: true }).count(), 1, 'The app and shared shell must reuse one skip link');
  const signIn = page.getByRole('link', { name: 'Sign in to the Skunkworks Academy learner portal', exact: true });
  assert.equal(await signIn.getAttribute('href'), 'https://portal.skunkworksacademy.com/');
  assert.equal(await page.locator('meta[name="swa-identity-shell-session"],meta[name="swa-public-return-context"]').count(), 0);
}

async function checkCrossTabTheme(page, context, pageErrors) {
  const peer = await context.newPage();
  const states = [];
  peer.on('pageerror', error => pageErrors.push('Second tab: ' + error.message));
  try {
    const response = await peer.goto(base + detailPath, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    await checkCanonicalShell(peer);
    // The second tab's real controls persist the preference. The first tab
    // must receive an actual browser storage event, not a synthetic event.
    for (const mode of ['dark', 'light', 'system']) {
      if (mode === 'system') {
        await peer.locator('.swa-global-footer__theme > summary').click();
        await peer.locator('.swa-global-footer__theme-option[data-theme-value="system"]').click();
      } else {
        await peer.locator('.swa-global-nav__theme').click();
      }
      await page.waitForFunction(mode => {
        const resolved = mode === 'system' ? 'light' : mode;
        const root = document.documentElement;
        const header = document.querySelector('.swa-global-nav__theme');
        const selected = [...document.querySelectorAll('.swa-global-footer__theme-option[aria-pressed="true"]')];
        return root.dataset.theme === resolved &&
          root.dataset.swaTheme === mode &&
          getComputedStyle(root).colorScheme === (mode === 'system' ? 'light dark' : mode) &&
          header?.getAttribute('aria-pressed') === String(resolved === 'dark') &&
          selected.length === 1 && selected[0].getAttribute('data-theme-value') === mode;
      }, mode);
      const state = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        preference: document.documentElement.dataset.swaTheme,
        colorScheme: getComputedStyle(document.documentElement).colorScheme,
        background: getComputedStyle(document.body).backgroundColor,
        headerPressed: document.querySelector('.swa-global-nav__theme').getAttribute('aria-pressed'),
        footerPreference: document.querySelector('.swa-global-footer__theme-option[aria-pressed="true"]').getAttribute('data-theme-value'),
        stored: localStorage.getItem('swa-theme'),
      }));
      assert.equal(state.background, mode === 'dark' ? 'rgb(17, 17, 17)' : 'rgb(247, 249, 252)');
      assert.equal(state.stored, mode);
      assert.equal(await peer.evaluate(() => localStorage.getItem('swa-theme')), mode);
      states.push(state);
    }
    return states;
  } finally {
    await peer.close();
  }
}

async function checkAxe(page, name) {
  const axe = await page.evaluate(() => window.axe.run(document.querySelector('main'), {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
  }));
  accessibility.push({ name, scope: 'Event page main content', violations: axe.violations, incomplete: axe.incomplete, passes: axe.passes.length });
  assert.deepEqual(axe.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => node.target) })), [], 'Automated WCAG A/AA violations in event content');
  if (name === 'catalogue-light-390' || name === 'catalogue-dark-390') {
    const shell = await page.evaluate(() => window.axe.run({ include: [['.swa-global-nav'], ['.swa-global-footer']] }, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
    }));
    accessibility.push({ name, scope: 'Canonical Academy shell snapshot; upstream diagnostics', violations: shell.violations, incomplete: shell.incomplete, passes: shell.passes.length });
    if (shell.violations.length) console.warn('UPSTREAM SHELL ' + name + ': ' + shell.violations.map(item => item.id).join(', '));
  }
}

async function searchScenarios(page) {
  const cards = page.locator('[data-event-card]:visible');
  const search = page.locator('#event-search');
  assert.equal(await cards.count(), 1);
  await search.fill('not-an-event-xyz');
  await page.locator('#no-results').waitFor({ state: 'visible' });
  assert.equal(await cards.count(), 0);
  await page.locator('#clear-filters').click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await cards.count(), 1);
  await page.locator('#event-status').selectOption('upcoming');
  assert.equal(await cards.count(), 0, 'No invented upcoming event');
  await page.locator('#event-status').selectOption('on-demand');
  assert.equal(await cards.count(), 1);
  const option = await page.locator('#event-topic option').evaluateAll(options => options.find(option => /cyber recovery/i.test(option.textContent))?.value);
  assert.ok(option, 'Cyber recovery topic must be discoverable');
  await page.locator('#event-topic').selectOption(option);
  assert.equal(await cards.count(), 1);
  await search.fill('COMMVAULT');
  assert.equal(await cards.count(), 1, 'Search is case-insensitive');
  await search.fill('<img src=x onerror="window.__eventsInjected=true">');
  assert.equal(await cards.count(), 0);
  assert.equal(await page.evaluate(() => window.__eventsInjected), undefined);
  assert.equal(await page.locator('main img[src="x"]').count(), 0, 'Query must never become HTML');
  await page.locator('#clear-filters').click();
  assert.equal(await cards.count(), 1);
  assert.equal(await page.locator('#results-summary').getAttribute('aria-live'), 'polite');
}

async function shareScenarios(page, rejected = false) {
  const text = await page.locator('#share-text').inputValue();
  assert.ok(text.includes('https://events.skunkworksacademy.com' + detailPath));
  const whatsapp = new URL(await page.locator('#whatsapp-share').getAttribute('href'));
  assert.equal(whatsapp.hostname, 'wa.me');
  assert.equal(whatsapp.searchParams.get('text'), text);
  const beforeStatus = await page.locator('#share-status').textContent();
  await page.locator('#copy-share').click();
  if (rejected) {
    await page.waitForFunction(before => document.querySelector('#share-status').textContent.trim() !== before.trim(), beforeStatus);
    assert.equal(await page.evaluate(() => window.__eventsCopiedText), undefined);
  } else {
    await page.waitForFunction(() => typeof window.__eventsCopiedText === 'string');
    assert.equal(await page.evaluate(() => window.__eventsCopiedText), text);
  }
  await page.locator('#select-share').click();
  assert.deepEqual(await page.locator('#share-text').evaluate(element => ({
    start: element.selectionStart, end: element.selectionEnd, focused: document.activeElement === element,
  })), { start: 0, end: text.length, focused: true });
  assert.equal(await page.locator('a[href$=".ics"]').count(), 0, 'On-demand content must not create a calendar appointment');
  const destination = page.getByRole('link', { name: 'Watch SHIFT on demand', exact: true }).first();
  assert.equal(await destination.getAttribute('href'), 'https://www.commvault.com/shift');
  const pendingDownload = page.waitForEvent('download');
  await page.locator('a[href="/assets/commvault-shift-skunkworks-social.png"][download]').click();
  const download = await pendingDownload;
  assert.equal(download.suggestedFilename(), 'commvault-shift-skunkworks-social.png');
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.readUInt32BE(16), 1080);
  assert.equal(bytes.readUInt32BE(20), 1350);
}

async function screenshotEvidence(page, record, path) {
  const screenshot = await page.screenshot({ path: output + '/' + record.name + '.png', fullPage: true });
  assert.ok(screenshot.length > 1024, 'Screenshot must contain rendered evidence');
  assert.equal(screenshot.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(screenshot.readUInt32BE(16), record.width);
  assert.ok(screenshot.readUInt32BE(20) >= 1000);
  record.screenshot = record.name + '.png';
  if (record.status !== 'passed') return;
  // Inspect actual PNG pixels as well as DOM metrics. Blank captures cannot
  // satisfy the rendering gate merely by having valid image dimensions.
  record.headingPixels = await page.evaluate(async png => {
    const heading = document.querySelector('h1');
    const bounds = heading.getBoundingClientRect();
    let surface = heading;
    let background;
    while (surface) {
      const value = getComputedStyle(surface).backgroundColor;
      if (value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent') { background = value; break; }
      surface = surface.parentElement;
    }
    const rgb = (background || 'rgb(255,255,255)').match(/[\d.]+/g).slice(0, 3).map(Number);
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(bounds.width); canvas.height = Math.ceil(bounds.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, bounds.left + scrollX, bounds.top + scrollY, bounds.width, bounds.height, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let ink = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] && Math.max(...rgb.map((value, channel) => Math.abs(pixels[index + channel] - value))) > 32) ink++;
    }
    return ink;
  }, screenshot.toString('base64'));
  assert.ok(record.headingPixels > 20, 'Screenshot must visibly render the ' + (path === detailPath ? 'detail' : 'catalogue') + ' heading');
}

const cases = [
  ...[320, 390, 768, 1440].flatMap(width => ['light', 'dark'].map(theme => ({
    name: 'catalogue-' + theme + '-' + width, width, theme, path: '/', kind: 'catalogue',
  }))),
  ...[{ width: 390, theme: 'light' }, { width: 1440, theme: 'dark' }].map(item => ({
    ...item, name: 'detail-' + item.theme + '-' + item.width, path: detailPath, kind: 'detail',
  })),
  { name: 'no-javascript-catalogue', width: 390, theme: 'light', path: '/', kind: 'no-js', javaScriptEnabled: false },
  { name: 'no-javascript-detail', width: 390, theme: 'dark', path: detailPath, kind: 'no-js', javaScriptEnabled: false },
  { name: 'shell-failure', width: 390, theme: 'light', path: '/', kind: 'shell-failure', shell: 'failed' },
  { name: 'shell-delayed', width: 390, theme: 'light', path: '/', kind: 'shell-delayed', shell: 'delayed' },
  { name: 'storage-blocked', width: 390, theme: 'dark', path: '/', kind: 'blocked', blockedStorage: true },
  { name: 'theme-cross-tab', width: 390, theme: 'light', path: '/', kind: 'cross-tab' },
  { name: 'clipboard-rejected', width: 390, theme: 'light', path: detailPath, kind: 'clipboard-rejected', clipboard: 'reject' },
];

try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  });
  browserVersion = browser.version();
  for (const item of cases) {
    const record = { name: item.name, width: item.width, theme: item.theme, status: 'running' };
    const harness = await prepareContext(item);
    const { page, context, unexpected, pageErrors, releaseShell } = harness;
    try {
      const response = await page.goto(base + item.path, { waitUntil: item.shell === 'delayed' ? 'commit' : 'domcontentloaded' });
      assert.equal(response.status(), 200);
      if (item.shell === 'delayed') {
        await page.locator('[data-sk-preserve-header]').waitFor({ state: 'visible' });
        assert.equal(await page.locator('.swa-global-nav').count(), 0);
        assert.equal(await page.locator('h1').isVisible(), true, 'Content must render while the shell is delayed');
        const fallbackMenu = page.locator('[data-sk-preserve-header] summary').first();
        await fallbackMenu.focus();
        assert.equal(await fallbackMenu.evaluate(element => document.activeElement === element), true);
        releaseShell();
        await page.waitForLoadState('domcontentloaded');
      }
      record.rendering = await renderedPage(page, item.path);
      if (item.kind === 'no-js' || item.kind === 'shell-failure') {
        assert.equal(await page.locator('.swa-global-nav').count(), 0);
        assert.equal(await page.locator('[data-sk-preserve-header]').isVisible(), true);
        assert.equal(await page.locator('[data-sk-preserve-footer]').isVisible(), true);
      } else {
        await checkCanonicalShell(page);
      }
      assert.equal(await page.getByRole('link', { name: /^Skip to (?:main )?content$/i, includeHidden: true }).count(), 1);
      if (item.shell === 'delayed') {
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Open Academy menu');
        record.focusAfterShell = await page.evaluate(() => document.activeElement.getAttribute('aria-label'));
      }
      record.layout = await checkLayout(page, item.theme);
      if (item.kind === 'no-js') {
        if (item.path === '/') {
          assert.equal(await page.locator('#event-filters').isVisible(), false);
          assert.equal(await page.locator('[data-event-card]:visible').count(), 1);
          assert.ok(await page.locator('main a[href="' + detailPath + '"]').count() > 0);
        } else {
          assert.equal(await page.locator('#share-text').isVisible(), true);
          assert.equal(await page.locator('a[href$=".png"][download]').isVisible(), true);
          assert.equal(await page.locator('a[href$=".ics"]').count(), 0);
        }
      } else {
        if (item.path === '/') {
          await page.locator('#event-filters').waitFor({ state: 'visible' });
          assert.equal(await page.locator('[data-event-card]:visible').count(), 1);
        }
        if (['shell-failure', 'blocked'].includes(item.kind) || item.name === 'catalogue-light-390') await searchScenarios(page);
        if (item.kind === 'detail' || item.kind === 'clipboard-rejected') await shareScenarios(page, item.kind === 'clipboard-rejected');
        if (item.name === 'catalogue-light-390') {
          const skip = page.locator('a[href="#main"]').first();
          await skip.focus();
          const focus = await skip.evaluate(element => ({ top: element.getBoundingClientRect().top, outline: getComputedStyle(element).outlineWidth }));
          assert.ok(focus.top >= 0);
          assert.equal(focus.outline, '3px');
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
          await page.getByRole('link', { name: 'Explore events', exact: true }).focus();
          await page.keyboard.press('Enter');
          assert.equal(await page.evaluate(() => document.activeElement.id), 'events');
          const toggle = page.getByRole('button', { name: 'Open Academy menu', exact: true });
          await toggle.click();
          const close = page.getByRole('button', { name: 'Close navigation', exact: true });
          await close.waitFor({ state: 'visible' });
          await page.keyboard.press('Escape');
          assert.equal(await close.isVisible(), false);
          assert.equal(await toggle.evaluate(element => document.activeElement === element), true);
        }
        if (item.kind === 'blocked') {
          const before = await page.locator('html').getAttribute('data-theme');
          await page.locator('.swa-global-nav__theme').click();
          assert.notEqual(await page.locator('html').getAttribute('data-theme'), before, 'Theme switching survives blocked storage');
          await page.locator('.swa-global-nav__theme').click();
        }
        if (item.kind === 'cross-tab') record.crossTabThemes = await checkCrossTabTheme(page, context, pageErrors);
        await checkAxe(page, item.name);
        if (item.name === 'catalogue-light-1440') {
          try {
            await page.emulateMedia({ media: 'print' });
            record.print = await page.evaluate(() => ({
              paddingTop: getComputedStyle(document.body).paddingTop,
              headerDisplay: getComputedStyle(document.querySelector('.swa-global-nav')).display,
              footerDisplay: getComputedStyle(document.querySelector('.swa-global-footer')).display,
            }));
            assert.deepEqual(record.print, { paddingTop: '0px', headerDisplay: 'none', footerDisplay: 'none' }, 'Printing removes reserved navigation space and chrome');
          } finally {
            await page.emulateMedia({ media: 'screen' });
          }
        }
      }
      assert.deepEqual(pageErrors, [], 'Page script errors');
      assert.deepEqual(unexpected, [], 'Unexpected/failed requests');
      assert.deepEqual(await context.cookies(base), [], 'The events journey must not create account cookies');
      record.status = 'passed';
    } catch (error) {
      record.status = 'failed';
      record.error = error.stack || String(error);
      record.code = error.code;
    } finally {
      releaseShell();
      try { await screenshotEvidence(page, record, item.path); }
      catch (error) { record.status = 'failed'; record.screenshotError = error.stack || String(error); }
      record.networkFailures = unexpected;
      record.pageErrors = pageErrors;
      results.push(record);
      await context.close();
      console.log(record.status.toUpperCase() + ' ' + record.name + (record.code ? ' (' + record.code + ')' : ''));
    }
    if (record.code === 'RENDERING_UNAVAILABLE') break;
  }
} catch (error) {
  results.push({ name: 'Browser setup', status: 'failed', error: error.stack || String(error) });
} finally {
  await writeFile(output + '/results.json', JSON.stringify({
    checkedAt: new Date().toISOString(), commit: process.env.GITHUB_SHA || null,
    nodeVersion: process.version, browserVersion,
    scope: 'Real Chromium with exact canonical shell snapshots and approved system fonts; controlled clipboard success/failure. Live services and real Microsoft sign-in are not exercised.',
    casesExpected: cases.length, results,
  }, null, 2));
  await writeFile(output + '/accessibility.json', JSON.stringify(accessibility, null, 2));
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

if (results.length !== cases.length || results.some(result => result.status !== 'passed')) {
  console.error('Events browser quality gate failed; inspect test-results/results.json and screenshots.');
  process.exitCode = 1;
}

