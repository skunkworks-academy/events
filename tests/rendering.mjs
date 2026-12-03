import assert from 'node:assert/strict';

// Empty font output can otherwise pass overflow and automated accessibility
// checks. A renderer must prove it can draw meaningful page text first.
export function assertRenderedText(metrics, { expectedHeading = /Learn\. Connect\./ } = {}) {
  if (!Number.isFinite(metrics.canvasWidth) || metrics.canvasWidth <= 0) {
    const error = new Error('Rendering unavailable: browser font metrics are zero or invalid. UI checks cannot pass.');
    error.code = 'RENDERING_UNAVAILABLE';
    throw error;
  }
  assert.ok(metrics.headingHeight > 0 && metrics.headingWidth > 0, 'Heading must occupy rendered space');
  assert.match(String(metrics.headingText || '').replace(/\s+/g, ' ').trim(), expectedHeading, 'Heading must contain visible rendered text');
  assert.ok(metrics.bodyTextLength > 100, 'The event page must contain visible rendered content');
}

