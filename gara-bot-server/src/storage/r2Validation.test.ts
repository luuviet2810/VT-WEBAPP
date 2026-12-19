import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { validateFileConstraints } from './r2.service.js';

test('validateFileConstraints supports JPG, PNG, WebP, HEIC, HEIF across images, photos, and documents', () => {
  for (const bucketType of ['images', 'photos', 'documents'] as const) {
    assert.equal(validateFileConstraints(bucketType, 'song_nung.jpg', 500_000, 'image/jpeg').valid, true);
    assert.equal(validateFileConstraints(bucketType, 'IMG_001.JPEG', 500_000, 'image/jpeg; charset=binary').valid, true);
    assert.equal(validateFileConstraints(bucketType, 'scan.png', 500_000, 'image/png').valid, true);
    assert.equal(validateFileConstraints(bucketType, 'photo.webp', 500_000, 'image/webp').valid, true);
    assert.equal(validateFileConstraints(bucketType, 'iphone.HEIC', 500_000, 'image/heic').valid, true);
    assert.equal(validateFileConstraints(bucketType, 'iphone.heif', 500_000, 'image/heif').valid, true);
  }
  assert.equal(validateFileConstraints('documents', 'contract.pdf', 1_000_000, 'application/pdf').valid, true);
  assert.equal(validateFileConstraints('images', 'virus.exe', 1000, 'application/octet-stream').valid, false);
  assert.equal(validateFileConstraints('images', '../secret.jpg', 1000, 'image/jpeg').valid, false);
  assert.equal(validateFileConstraints('images', 'too_big.jpg', 11 * 1024 * 1024, 'image/jpeg').valid, false);
});
