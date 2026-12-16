import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mergeConcurrentBranding } from './brandingMerge.js';

describe('mergeConcurrentBranding', () => {
  const allowed = ['siteName', 'primaryColor', 'themeFooterBackground', 'phoneDisplay'] as const;

  it('auto-merges non-conflicting concurrent edits from Admin and Partner', () => {
    const result = mergeConcurrentBranding({
      currentName: 'TUAN AUTO',
      currentBranding: {
        primaryColor: '#111111', // Admin updated primaryColor
        themeFooterBackground: '#10132f',
        phoneDisplay: '010-1111-2222',
      },
      currentUpdatedAt: '2026-12-16T10:05:00.000Z',
      incomingName: 'TUAN AUTO',
      incomingBranding: {
        primaryColor: '#2563EB', // Partner still had old value
        themeFooterBackground: '#222222', // Partner updated footerBackground
        phoneDisplay: '010-1111-2222',
      },
      baseUpdatedAt: '2026-12-16T10:00:00.000Z',
      baseName: 'TUAN AUTO',
      baseBranding: {
        primaryColor: '#2563EB',
        themeFooterBackground: '#10132f',
        phoneDisplay: '010-1111-2222',
      },
      allowedKeys: allowed,
    });

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.mergedBranding.primaryColor, '#111111');
      assert.equal(result.mergedBranding.themeFooterBackground, '#222222');
      assert.deepEqual(result.autoMergedFields, ['primaryColor']);
    }
  });

  it('detects conflicts when both sides edit the same field differently', () => {
    const result = mergeConcurrentBranding({
      currentName: 'TUAN AUTO',
      currentBranding: { primaryColor: '#111111' },
      currentUpdatedAt: '2026-12-16T10:05:00.000Z',
      incomingName: 'TUAN AUTO',
      incomingBranding: { primaryColor: '#999999' },
      baseUpdatedAt: '2026-12-16T10:00:00.000Z',
      baseName: 'TUAN AUTO',
      baseBranding: { primaryColor: '#2563EB' },
      allowedKeys: allowed,
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.conflicts.length, 1);
      assert.equal(result.conflicts[0].field, 'primaryColor');
      assert.equal(result.conflicts[0].serverValue, '#111111');
      assert.equal(result.conflicts[0].clientValue, '#999999');
    }
  });

  it('allows forceOverwrite to resolve conflicts when explicitly chosen', () => {
    const result = mergeConcurrentBranding({
      currentName: 'TUAN AUTO',
      currentBranding: { primaryColor: '#111111' },
      currentUpdatedAt: '2026-12-16T10:05:00.000Z',
      incomingName: 'TUAN AUTO',
      incomingBranding: { primaryColor: '#999999' },
      baseUpdatedAt: '2026-12-16T10:00:00.000Z',
      baseName: 'TUAN AUTO',
      baseBranding: { primaryColor: '#2563EB' },
      allowedKeys: allowed,
      forceOverwrite: true,
    });

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.mergedBranding.primaryColor, '#999999');
    }
  });
});
