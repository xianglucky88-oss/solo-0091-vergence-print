import assert from 'node:assert/strict';
import { sampleDepth } from '../domain/sample.js';
import { depthMap } from '../domain/depth.js';
import { fromRgba } from '../domain/depth-import.js';
import { defaults } from '../domain/geometry.js';
import { disparity } from '../domain/disparity.js';
import { inspectRow } from '../domain/inspect.js';
import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';
import { renderMixedPlate } from '../domain/mixed-render.js';
import { DIRECTIONS } from '../domain/mixed-plate.js';

const map = sampleDepth();
const output = render(map, defaults);
assert.equal(output.pixels.length, 640 * 320 * 4);
assert.equal(Object.values(output.totals).reduce((sum, count) => sum + count), 640 * 320);
assert.ok(output.totals.occluded > 0);
console.log('通过 · 示例尺寸、遮挡和像素统计');
const row = inspectRow(map, 160, output.optics);
for (const link of row.filter(link => link.state === 'linked')) {
  const a = (160 * map.width + link.left) * 4;
  const b = (160 * map.width + link.right) * 4;
  assert.deepEqual(output.pixels.slice(a, a + 4), output.pixels.slice(b, b + 4));
}
assert.ok(row.some(link => link.state === 'occluded' && link.hiddenLeft !== link.hiddenRight));
console.log('通过 · 双眼有效对的颜色一致、单眼遮挡存在');
const flat = depthMap(96, 4, () => 0);
const options = { ...defaults, period: 24 };
const flatPrint = render(flat, options);
assert.deepEqual(flatPrint.totals, { linked: 288, occluded: 0, outside: 96 });
assert.equal(disparity(0, options), 24);
assert.ok(disparity(1, options) < 24);
assert.deepEqual(flatPrint.pixels, render(flat, options).pixels);
assert.notDeepEqual(flatPrint.pixels, render(flat, { ...options, seed: 4 }).pixels);
console.log('通过 · 平面周期、近深度间距与种子复现');
const gray = new Uint8Array(64 * 4).fill(255);
gray.set([0, 0, 0, 255]);
const imported = fromRgba(64, 1, gray);
assert.deepEqual(depthPixels(imported).slice(0, 8), new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]));
gray[3] = 0;
assert.throws(() => fromRgba(64, 1, gray), /不透明/);
assert.throws(() => render(flat, { ...options, period: 96 }), /间距/);
console.log('通过 · 导入、预览和输入验证');

const monoOptions = { ...defaults, period: 12, relief: 0.25, seed: 195, palette: 'mono' };
const flatPlate = depthMap(64, 32, () => 0);
const mixedMarkers = [
  { x: 22, y: 20, direction: DIRECTIONS.horizontal, weight: 5 },
  { x: 46, y: 8, direction: DIRECTIONS.horizontal, weight: 4 },
  { x: 40, y: 14, direction: DIRECTIONS.diagonal, weight: 1 },
  { x: 2, y: 10, direction: DIRECTIONS.diagonal, weight: 9 },
];
const pins = [
  { x: 16, y: 20, color: [240, 240, 240] },
  { x: 52, y: 8, color: [174, 174, 174] },
];
const mixedOutput = renderMixedPlate(flatPlate, monoOptions, mixedMarkers, pins);
assert.deepEqual(mixedOutput.totals, { retained: 2, occluded: 0, outside: 1, conflict: 1 });
assert.equal(mixedOutput.requests[0].state, 'retained');
assert.equal(mixedOutput.requests[1].state, 'retained');
assert.equal(mixedOutput.requests[2].state, 'conflict');
assert.equal(mixedOutput.requests[3].state, 'outside');
const colorAt = (output, x, y) => output.pixels.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3);
assert.deepEqual(colorAt(mixedOutput, 16, 20), new Uint8ClampedArray([240, 240, 240]));
assert.deepEqual(colorAt(mixedOutput, 52, 8), new Uint8ClampedArray([174, 174, 174]));
assert.deepEqual(colorAt(mixedOutput, 28, 20), new Uint8ClampedArray([240, 240, 240]));
assert.deepEqual(colorAt(mixedOutput, 46, 8), new Uint8ClampedArray([174, 174, 174]));
console.log('通过 · 混合方向标记的冲突、越界和钉点配色');

const bumpedPlate = depthMap(64, 32, (x, y) => (x === 23 && y === 20 ? 1 : 0));
const bumpedOutput = renderMixedPlate(bumpedPlate, monoOptions, mixedMarkers, pins);
assert.deepEqual(bumpedOutput.totals, { retained: 2, occluded: 1, outside: 1, conflict: 0 });
assert.equal(bumpedOutput.requests[0].state, 'occluded');
assert.equal(bumpedOutput.requests[0].hiddenRight, true);
assert.equal(bumpedOutput.requests[2].state, 'retained');
assert.deepEqual(colorAt(bumpedOutput, 16, 20), new Uint8ClampedArray([240, 240, 240]));
assert.deepEqual(colorAt(bumpedOutput, 52, 8), new Uint8ClampedArray([174, 174, 174]));
console.log('通过 · 近点遮挡、冲突解除和指定钉色保持');
