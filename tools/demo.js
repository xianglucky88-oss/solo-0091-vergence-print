import assert from 'node:assert/strict';
import { sampleDepth } from '../domain/sample.js';
import { depthMap } from '../domain/depth.js';
import { fromRgba } from '../domain/depth-import.js';
import { defaults } from '../domain/geometry.js';
import { disparity } from '../domain/disparity.js';
import { inspectRow } from '../domain/inspect.js';
import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';
import { verifyLampAcceptance } from './lamp-acceptance.js';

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

verifyLampAcceptance();
console.log('通过 · 闭合灯罩制版全流程验收');
