import assert from 'node:assert/strict';
import { sampleDepth } from '../domain/sample.js';
import { depthMap } from '../domain/depth.js';
import { fromRgba } from '../domain/depth-import.js';
import { defaults } from '../domain/geometry.js';
import { disparity } from '../domain/disparity.js';
import { inspectRow } from '../domain/inspect.js';
import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';
import { decodeCycleSequence } from '../domain/cycle-import.js';
import { solveCycle } from '../domain/cycle.js';
import {
  acceptanceRgbaFrames,
  acceptanceMarkers,
  acceptanceOptions,
  acceptanceExpectations,
} from '../domain/cycle-scenario.js';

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

// 循环制版：题目给定的三张 64×1 深度图（间距 12、幅度 1/4、种子 193，A=编号1、B=编号2）。
const cyclePixel = (frame, p) => frame.pixels[p * 4];
for (const variant of ['occluder', 'transparent']) {
  const expectation = acceptanceExpectations[variant];
  const cycleFrames = decodeCycleSequence(acceptanceRgbaFrames(variant));
  const cycle = solveCycle(cycleFrames, acceptanceOptions, acceptanceMarkers());
  assert.equal(cycle.frameCount, 3);
  for (const p of expectation.middlePoints) {
    assert.equal(cyclePixel(cycle.frames[1], p), expectation.middleColor, `第二帧印点 ${p}`);
  }
  assert.equal(cyclePixel(cycle.frames[1], 52), expectation.middleX52, '第二帧横坐标 52');
  assert.equal(cyclePixel(cycle.frames[2], 16), expectation.lastALeft16, '第三帧 A 左眼印点 16');
  assert.equal(cycle.totalChanges, expectation.totalChanges, `整圈变化次数（${variant}）`);
  // 每帧有效等色关系在成图中成立，且整幅只有 20/240 两级不透明灰。
  for (const frame of cycle.frames) {
    for (const row of frame.rows) {
      for (const candidate of row.candidates) {
        if (candidate.linked) {
          assert.equal(frame.chosenBits[candidate.dotLeft], frame.chosenBits[candidate.dotRight]);
        }
      }
    }
    for (let p = 0; p < frame.chosenBits.length; p += 1) {
      const i = p * 4;
      assert.equal(frame.pixels[i + 3], 255);
      assert.equal(frame.pixels[i], frame.pixels[i + 1]);
      assert.equal(frame.pixels[i + 1], frame.pixels[i + 2]);
      assert.ok(frame.pixels[i] === 20 || frame.pixels[i] === 240);
    }
    if (frame.index === 0) {
      assert.deepEqual(Array.from(frame.chosenBits), Array.from(frame.referenceBits), '首帧保持两级参考稿');
    }
  }
  // 全透明像素（第二帧 x=23 的白底像素）不得成为候选。
  const secondRow = cycle.frames[1].rows[0].candidates;
  assert.ok(!secondRow.some(candidate => candidate.center === 23));
  console.log(`通过 · 循环制版验收（${variant === 'occluder' ? '第三帧23为深度一' : '第三帧23全透明'}）：第二帧 16/28/40=${expectation.middleColor}，整圈 ${expectation.totalChanges} 次变化`);
}
assert.throws(
  () => decodeCycleSequence([{ width: 64, height: 1, rgba: (() => { const a = new Uint8ClampedArray(256); a[3] = 9; return a; })() }, { width: 64, height: 1, rgba: new Uint8ClampedArray(256) }]),
  /输入无效|半透明/,
);
assert.throws(() => solveCycle(decodeCycleSequence(acceptanceRgbaFrames()), acceptanceOptions, Array.from({ length: 9 }, () => ({ tracks: [null, null, null] }))), /8 处/);
console.log('通过 · 循环制版透明度与编号数量校验');
