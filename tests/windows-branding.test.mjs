import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderInstallerBitmap } from '../scripts/windows-branding.mjs';

test('encode NSIS artwork bottom-up without mirroring or swapping colors', () => {
  const bitmap = renderInstallerBitmap(`
    <svg xmlns="http://www.w3.org/2000/svg" width="2" height="2">
      <rect width="2" height="2" fill="white"/>
      <rect width="1" height="1" fill="red"/>
      <rect x="1" y="1" width="1" height="1" fill="blue"/>
    </svg>`);
  assert.equal(bitmap.readInt32LE(22), 2);
  const pixelOffset = bitmap.readUInt32LE(10);
  const white = [255, 255, 255, 255];
  const blue = [255, 0, 0, 255];
  const red = [0, 0, 255, 255];
  assert.deepEqual([...bitmap.subarray(pixelOffset)], [...white, ...blue, ...red, ...white]);
});
