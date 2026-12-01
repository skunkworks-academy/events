import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createPreviewServer } from '../scripts/serve.mjs';
import { assertRenderedText } from './rendering.mjs';

const require = createRequire(import.meta.url);
const output = fileURLToPath(new URL('../test-results/', import.meta.url));
const approvedImages = new Set(['www.skunkworks.africa', 'skunkworks.africa'].flatMap(host =>
  ['black', 'white'].map(colour => `https://${host}/assets/logo-${colour}.png`)));
const results = [];
const accessibility = [];
const server = createPreviewServer();
let browser;
let browserVersion;
await mkdir(output, { recursive: true });

try {
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
  });
  browserVersion = browser.version();

  cases: for (const width of [320, 390, 768, 1440]) for (const theme of ['light', 'dark']) {
    const name = `${theme}-${width}`;
    const record = { name, width, theme, status: 'running' };
    const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: theme });
    const networkFailures = [];
    await context.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = request.url();
      if (request.method() === 'GET' && (url.startsWith(base + '/') || approvedImages.has(url))) return route.continue();
      networkFailures.push(`Unexpected request: ${request.method()} ${url}`);
      await route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('requestfailed', request => {
      if (request.failure()?.errorText !== 'net::ERR_ABORTED') networkFailures.push(`${request.url()}: ${request.failure()?.errorText}`);
    });
    page.on('response', response => {
      if (response.status() >= 400 && new URL(response.url()).pathname !== '/favicon.ico') networkFailures.push(`HTTP ${response.status()}: ${response.url()}`);
    });

    try {
      const response = await page.goto(base, { waitUntil: 'domcontentloaded' });
      assert.equal(response.status(), 200);
      await page.evaluate(() => document.fonts.ready);
      record.rendering = await page.evaluate(() => {
        const context = document.createElement('canvas').getContext('2d');
        context.font = '20px sans-serif';
        const heading = document.querySelector('h1');
        const bounds = heading.getBoundingClientRect();
        return {
          canvasWidth: context.measureText('Skunkworks Academy').width,
          headingWidth: bounds.width,
          headingHeight: bounds.height,
          headingText: heading.innerText,
          bodyTextLength: document.body.innerText.length,
        };
      });
      assertRenderedText(record.rendering);
      await page.waitForFunction(() => [...document.images].every(image => image.complete && image.naturalWidth > 0));
      assert.equal(await page.locator('main').count(), 1);
      assert.equal(await page.locator('h1').count(), 1);
      assert.equal(await page.locator('form,input,textarea,select,script').count(), 0);
      assert.equal(await page.getByRole('link', { name: 'Course catalogue', exact: true }).getAttribute('href'), 'https://www.skunkworksacademy.com/courses');
      assert.equal(await page.getByRole('link', { name: 'Learner portal', exact: true }).getAttribute('href'), 'https://portal.skunkworksacademy.com/');
      assert.equal(await page.getByRole('heading', { level: 2 }).textContent(), 'Event archive');
      assert.ok(Date.parse(await page.locator('time').getAttribute('datetime')) < Date.now());
      const state = await page.evaluate(() => ({
        width: innerWidth,
        contentWidth: document.documentElement.scrollWidth,
        background: getComputedStyle(document.body).backgroundColor,
        logo: document.querySelector('.brand img').currentSrc,
        localStorage: localStorage.length,
        sessionStorage: sessionStorage.length,
      }));
      assert.ok(state.contentWidth <= state.width + 1, `Horizontal overflow: ${JSON.stringify(state)}`);
      assert.equal(state.background, theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(17, 17, 17)');
      assert.ok(state.logo.endsWith(theme === 'light' ? 'logo-black.png' : 'logo-white.png'));
      assert.equal(state.localStorage, 0);
      assert.equal(state.sessionStorage, 0);
      assert.deepEqual(await context.cookies(base), []);
      record.layout = state;

      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Skip to content');
      const skip = await page.locator('.skip').evaluate(element => ({ top: element.getBoundingClientRect().top, outline: getComputedStyle(element).outlineWidth }));
      assert.ok(skip.top >= 0, 'Focused skip link must be on screen');
      assert.equal(skip.outline, '3px');
      await page.keyboard.press('Enter');
      await page.waitForURL(`${base}/#main`);
      assert.equal(new URL(page.url()).hash, '#main');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'main', 'Skip link must move keyboard focus into main');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Explore events');
      await page.keyboard.press('Enter');
      await page.waitForURL(`${base}/#events`);
      assert.equal(new URL(page.url()).hash, '#events');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'events', 'Explore link must move keyboard focus into the archive');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Visit event organiser');

      const axe = await page.evaluate(() => window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      }));
      accessibility.push({ name, violations: axe.violations, incomplete: axe.incomplete, passes: axe.passes.length });
      assert.deepEqual(axe.violations.map(violation => ({ id: violation.id, impact: violation.impact, nodes: violation.nodes.map(node => node.target) })), [], 'Automated WCAG A/AA violations');
      assert.deepEqual(pageErrors, [], 'Page script errors');
      assert.deepEqual(networkFailures, [], 'Failed assets or unexpected background requests');
      record.status = 'passed';
    } catch (error) {
      record.status = 'failed';
      record.error = error.stack || String(error);
      record.code = error.code;
    } finally {
      try {
        const screenshot = await page.screenshot({ path: `${output}/${name}.png`, fullPage: true });
        assert.ok(screenshot.length > 1024, 'Screenshot must contain rendered evidence');
        assert.equal(screenshot.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Screenshot must be a PNG');
        assert.equal(screenshot.readUInt32BE(16), width, 'Screenshot width must match the viewport');
        assert.ok(screenshot.readUInt32BE(20) >= 1000, 'Screenshot must include the visible page');
        record.screenshot = `${name}.png`;
        if (record.status === 'passed') {
          // Inspect the actual PNG's heading area as well as DOM metrics. A
          // dimensionally valid but blank screenshot must never satisfy the gate.
          record.headingPixels = await page.evaluate(async ({ png, dark }) => {
            const bounds = document.querySelector('h1').getBoundingClientRect();
            const image = new Image();
            image.src = `data:image/png;base64,${png}`;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(bounds.width);
            canvas.height = Math.ceil(bounds.height);
            const context = canvas.getContext('2d');
            context.drawImage(image, bounds.left + scrollX, bounds.top + scrollY, bounds.width, bounds.height, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
            const background = dark ? 17 : 255;
            let ink = 0;
            for (let index = 0; index < pixels.length; index += 4) {
              if (pixels[index + 3] > 0 && Math.max(...[0, 1, 2].map(channel => Math.abs(pixels[index + channel] - background))) > 32) ink++;
            }
            return ink;
          }, { png: screenshot.toString('base64'), dark: theme === 'dark' });
          assert.ok(record.headingPixels > 20, 'Screenshot must visibly render the heading text');
        }
      } catch (error) {
        record.status = 'failed';
        record.screenshotError = error.stack || String(error);
      }
      results.push(record);
      await context.close();
      console.log(`${record.status.toUpperCase()} ${name}${record.code ? ` (${record.code})` : ''}`);
    }
    if (record.code === 'RENDERING_UNAVAILABLE') break cases;
  }
} catch (error) {
  results.push({ name: 'Browser setup', status: 'failed', error: error.stack || String(error) });
} finally {
  await writeFile(`${output}/results.json`, JSON.stringify({
    checkedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || null,
    nodeVersion: process.version,
    browserVersion,
    casesExpected: 8,
    results,
  }, null, 2));
  await writeFile(`${output}/accessibility.json`, JSON.stringify(accessibility, null, 2));
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}

if (results.length !== 8 || results.some(result => result.status !== 'passed')) {
  console.error('Events browser quality gate failed; inspect test-results/results.json and screenshots.');
  process.exitCode = 1;
}
