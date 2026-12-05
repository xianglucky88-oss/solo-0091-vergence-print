import assert from 'node:assert/strict';
import { sampleDepth } from '../domain/sample.js';
import { depthMap } from '../domain/depth.js';
import { fromRgba } from '../domain/depth-import.js';
import { defaults } from '../domain/geometry.js';
import { disparity } from '../domain/disparity.js';
import { inspectRow } from '../domain/inspect.js';
import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';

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
import { stereoChains } from '../domain/chain-map.js';
import { spreadInk } from '../domain/bleed.js';
import { solveReink } from '../domain/reink.js';

// 渗墨重排：用一小块等色链图，核对扩散、整链、止步与放宽规则。
const chains = stereoChains(depthMap(96, 8, () => 0.5), { ...defaults, period: 24 });
assert.equal(chains.chainOf.length, 96 * 8);
const flatPlate = new Uint8Array(96 * 8).fill(1);
const flatPaper = spreadInk(flatPlate, 96, 8);
assert.ok(flatPaper.every(value => value === 1));
const cornerPlate = new Uint8Array(3 * 3);
cornerPlate[0] = 1;
const cornerPaper = spreadInk(cornerPlate, 3, 3);
assert.deepEqual([...cornerPaper], [1, 1, 0, 1, 0, 0, 0, 0, 0]);
console.log('通过 · 渗墨按上下左右扩散且超出纸边不计');

// 三链小图：只有一个墨点，纸样把右侧那一格与其余白格拉成半黑半白。
const smallChainOf = [0, 1, 1, 0, 2, 2];
const smallInk = [1, 0, 0];
const base = solveReink({ width: 3, height: 2, chainOf: smallChainOf, chainInk: smallInk, allowed: [], regions: [], calibration: null });
assert.equal(base.feasible, false);
const repaired = solveReink({ width: 3, height: 2, chainOf: smallChainOf, chainInk: smallInk, allowed: [0, 1, 2], regions: [], calibration: null });
assert.equal(repaired.feasible, true);
assert.ok(repaired.changes >= 1);
const repairedPaper = spreadInk(repaired.plate, 3, 2);
for (let chain = 0; chain < 3; chain += 1) {
  const cells = [];
  for (let cell = 0; cell < 6; cell += 1) if (smallChainOf[cell] === chain) cells.push(cell);
  assert.equal(new Set(cells.map(cell => repairedPaper[cell])).size, 1);
}
console.log('通过 · 只改动被勾选的链，其余保持原状');

// 一条链若同时染黑与仍白，纸样上不合法；给出无解并逐项停用核对。
const split = solveReink({ width: 3, height: 2, chainOf: [0, 0, 1, 0, 0, 2], chainInk: [1, 0, 0], allowed: [], regions: [], calibration: { start: 'white', points: [[2, 0]] } });
assert.equal(split.feasible, false);
const splitRelaxed = solveReink({ width: 3, height: 2, chainOf: [0, 0, 1, 0, 0, 2], chainInk: [0, 0, 0], allowed: [], regions: [], calibration: { start: 'white', points: [[2, 0]] }, relax: { skipAlternation: true } });
assert.equal(splitRelaxed.feasible, true);
assert.equal(splitRelaxed.skippedAlternation, true);
assert.throws(() => solveReink({ width: 3, height: 2, chainOf: [0, 0, 1, 0, 0, 2], chainInk: [1, 0, 0], allowed: [0], regions: [{ x0: 0, y0: 0, x1: 2, y1: 1, min: 0, max: 9 }], calibration: null, relax: { skipAllRegions: true, skipAlternation: true } }), /每次只选一项/);
console.log('通过 · 起色交替冲突可单独停用，停用时两项互斥');

// 分区点数：小图可行与不可行两例。
const regionOk = solveReink({ width: 3, height: 2, chainOf: [0, 0, 1, 0, 0, 2], chainInk: [1, 0, 0], allowed: [0, 1, 2], regions: [{ x0: 0, y0: 0, x1: 2, y1: 0, min: 3, max: 3 }], calibration: null });
assert.equal(regionOk.feasible, true);
assert.equal(regionOk.regionCounts[0].black, 3);
const regionNo = solveReink({ width: 3, height: 2, chainOf: [0, 0, 1, 0, 0, 2], chainInk: [1, 0, 0], allowed: [], regions: [{ x0: 0, y0: 0, x1: 2, y1: 0, min: 0, max: 0 }], calibration: null });
assert.equal(regionNo.feasible, false);
console.log('通过 · 分区点数上下限与无解报告');
