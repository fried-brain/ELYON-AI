import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRgbaBuffer, nameRgbColor } from './vision';

test('names primary RGB colors accurately', () => {
  assert.equal(nameRgbColor(220, 30, 30), 'Red');
  assert.equal(nameRgbColor(25, 175, 65), 'Green');
  assert.equal(nameRgbColor(30, 95, 225), 'Blue');
  assert.equal(nameRgbColor(12, 12, 14), 'Deep Black');
  assert.equal(nameRgbColor(248, 248, 250), 'Pure White');
});

test('detects edges, dominant color, and foreground regions without claiming neural object recognition', () => {
  const width = 32;
  const height = 32;
  const rgba = new Uint8ClampedArray(width * height * 4);
  // Dark background with a bright blue centered rectangle
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const inside = x >= 8 && x < 24 && y >= 8 && y < 24;
      rgba[idx] = inside ? 30 : 12;
      rgba[idx + 1] = inside ? 110 : 14;
      rgba[idx + 2] = inside ? 230 : 18;
      rgba[idx + 3] = 255;
    }
  }

  const result = analyzeRgbaBuffer(rgba, width, height, 'Blue Square');
  assert.equal(result.modelIdentified, null);
  assert.ok(result.directlyDetected.edgeDensity > 0.02);
  assert.ok(result.directlyDetected.regionsDetected >= 1);
  assert.ok(result.directlyDetected.dominantColors.some((c) => c.name === 'Blue'));
  assert.ok(result.directlyDetected.geometricEstimate.includes('rectilinear'));
  assert.ok(result.unknownContentNotice.includes('NOT claimed'));
});
