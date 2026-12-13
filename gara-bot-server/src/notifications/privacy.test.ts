import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { renderNotificationMessage } from './messageRenderer.js';
import { extractVerifiedCheckSheetIssues } from './checksheetInspector.js';

const secret = 'PRIVATE_CUSTOMER_01012345678';
const render = (eventType: Parameters<typeof renderNotificationMessage>[0]['eventType'], payload: Record<string, unknown>) =>
  renderNotificationMessage({ eventType, entityId: '123', payload, adminWebUrl: 'https://example.com' }).html;

test('customer request shows only catalog choices, including for old queued payloads', () => {
  const html = render('customer_request.created', {
    preferredBrands: ['kia', 'other', secret],
    preferredModels: ['kia::Morning', 'other', `kia::${secret}`],
    brandsModelsSummary: secret,
  });
  assert.match(html, /KIA.*Hãng khác.*Morning.*Dòng xe khác/);
  assert.ok(!html.includes(secret));
  assert.ok(!render('customer_request.created', { brandsModelsSummary: secret }).includes(secret));
});

test('checksheet details and old issue summaries never reach notifications', () => {
  const issues = extractVerifiedCheckSheetIssues({ type: 'out', out_check: { cameraLui: { status: 'error', detail: secret } } });
  assert.equal(issues.issueCount, 1);
  assert.ok(!issues.issueSummary?.includes(secret));
  const html = render('checksheet.completed', { issueCount: 1, issueSummary: secret, model: secret, plate: '12가3456' });
  assert.ok(!html.includes(secret));
  assert.match(html, /1 vấn đề/);
  assert.match(html, /3456/);
});

test('overdue tasks omit free-form titles and vehicle labels in both formats', () => {
  for (const payload of [{ tasks: [{ title: secret, vehicleLabel: secret }] }, { taskTitle: secret, vehicleLabel: secret }]) {
    assert.ok(!render('task.overdue', payload).includes(secret));
  }
});
