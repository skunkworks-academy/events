import assert from 'node:assert/strict';

// A browser without working fonts can report no overflow and no axe violations
// while drawing an empty page. Reject that environment before assessing the UI.
export function assertRenderedText(metrics) {
  if (!Number.isFinite(metrics.canvasWidth) || metrics.canvasWidth <= 0) {
    const error = new Error('Rendering unavailable: browser font metrics are zero or invalid. UI checks cannot pass.');
    error.code = 'RENDERING_UNAVAILABLE';
    throw error;
  }
  assert.ok(metrics.headingHeight > 0 && metrics.headingWidth > 0, 'Heading must occupy rendered space');
  assert.match(metrics.headingText.replace(/\s+/g, ' ').trim(), /Learn\. Connect\./, 'Heading must contain visible rendered text');
  assert.ok(metrics.bodyTextLength > 100, 'The event page must contain visible rendered content');
}
