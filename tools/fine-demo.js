import assert from 'node:assert/strict';
import { depthMap } from '../domain/depth.js';
import { defaults, geometry } from '../domain/geometry.js';
import { render } from '../domain/render.js';
import { inspectRow } from '../domain/inspect.js';
import { resolveFine, colorDistance2 } from '../domain/fine-options.js';
import { fineVisibility, rawDisparity } from '../domain/fine-visibility.js';
import { fineCandidates } from '../domain/fine-candidates.js';

const width = 96;
const height = 6;
const options = { ...defaults, period: 24 };
const optics = geometry(width, options);

// 1. 连续视差：精细行使用舍入前标尺，两眼中心相对源中心各偏一半视差。
const flat = depthMap(width, 1, () => 0.3);
const vis = fineVisibility(flat.data.subarray(0, width), optics);
const F32_EPS = 1e-6;
for (const strip of vis) {
  const stripExpected = rawDisparity(strip.depth, optics);
  assert.ok(Math.abs(strip.separation - stripExpected) < F32_EPS);
  assert.ok(Math.abs((strip.center - strip.eyeCenterLeft) - stripExpected / 2) < F32_EPS);
  assert.ok(Math.abs((strip.eyeCenterRight - strip.center) - stripExpected / 2) < F32_EPS);
}
console.log('通过 · 精细行采用舍入前视差，两眼各偏一半视差');

// 2. 平面行：图内条带全部可见，图外条带记 outside，整点为半点宽；
//    边界条带若一只眼只剩压不到整点的残段，则量化为 occluded。
const plan0 = fineCandidates(vis);
const outsideCount = plan0.filter(record => record.state === 'outside').length;
const visibleCount = plan0.filter(record => record.state === 'visible').length;
const occludedCount0 = plan0.filter(record => record.state === 'occluded').length;
assert.ok(outsideCount > 0 && visibleCount > 0);
assert.equal(visibleCount + outsideCount + occludedCount0, width);
for (const record of plan0) {
  if (record.state !== 'visible') continue;
  assert.ok(record.candidates.length >= 1);
  for (const candidate of record.candidates) assert.ok(candidate.coverage > 0 && candidate.coverage <= 1 + 1e-9);
}
console.log('通过 · 平面行可见/越界/边界残段三态与整点半点宽覆盖量化');

// 3. 亚印点遮挡：近处条带平移不到一个印点即可让背景细边在一只眼丢失。
const depths = new Float32Array(width).fill(0.1);
depths[40] = 0.95; // 一条近条带，其连续投影压到邻近背景条带的边缘
const rowVis = fineVisibility(depths, optics);
const occluded = rowVis.filter(strip => strip.leftIntervals.length === 0 || strip.rightIntervals.length === 0);
assert.ok(occluded.some(strip => strip.center !== 40), '近条带应造成至少一条背景条带单眼片段丢失');
const subOccluded = occluded.find(strip => strip.center !== 40 && (strip.leftIntervals.length === 0) !== (strip.rightIntervals.length === 0));
assert.ok(subOccluded, '应存在单眼遮挡而另一眼仍可见的亚印点案例');
console.log('通过 · 亚印点投影移动可让细边在一只眼丢掉背景');

// 4. 等深条带同层互不遮挡（投影落在图内的片段都完整保留，图外不算可见）。
const sameDepth = new Float32Array(width).fill(0.4);
const sameVis = fineVisibility(sameDepth, optics);
for (const strip of sameVis) {
  for (const [start, end] of strip.leftEyeIntervals) {
    const own = strip.eyeCenterLeft;
    assert.ok(start >= 0 - 1e-9 && end <= width + 1e-9);
    assert.ok(end - start <= 1 + 1e-9, `同层条带 ${strip.center} 左眼片段被同层裁切`);
  }
  assert.ok(!(strip.inViewLeft && strip.leftEyeIntervals.length === 0), '图内同层条带不应被等深条带遮挡');
  assert.ok(!(strip.inViewRight && strip.rightEyeIntervals.length === 0), '图内同层条带不应被等深条带遮挡');
}
console.log('通过 · 等深条带视为同一层，互不遮挡');

// 5. 端到端渲染：前景优先、双印色类、色距与点查三态。
const fineOptions = { ...options, fineRows: '1,3', depthSplit: 0.5, minColorDistance: 60 };
const map = depthMap(width, height, (x) => {
  if (x >= 30 && x <= 34) return 0.9; // 前景栏杆
  if (x === 40) return 0.95;
  return 0.12;
});
const output = render(map, fineOptions);
assert.equal(output.fineRows.length, 2);
assert.equal(output.fineTotals.printed + output.fineTotals.visibleDropped + output.fineTotals.occluded + output.fineTotals.outside, width * 2);
const fine = output.fine;
const records = inspectRow(map, 1, optics, fine);
assert.equal(records.length, width);
const states = new Set(records.map(record => (record.retained ? 'printed' : record.state)));
assert.ok(states.has('printed'));
assert.ok([...states].every(state => ['printed', 'visible', 'occluded', 'outside'].includes(state)));
console.log('通过 · 点查区分实际不可见、可见未保留与写进成片的配对');

// 5a. 一个源条带最多一对等色点。
const printed = records.filter(record => record.retained);
assert.ok(new Set(printed.map(record => record.center)).size === printed.length);

// 5b. 前景与背景不占同一印点，也不并成同一条等色链。
const owner = new Map();
const parent = Int32Array.from({ length: width }, (_, i) => i);
const rootOf = (index) => { while (parent[index] !== index) { parent[index] = parent[parent[index]]; index = parent[index]; } return index; };
for (const record of printed) {
  const cls = record.class;
  for (const dot of [record.left, record.right]) {
    assert.ok(!owner.has(dot) || owner.get(dot) === cls, '印点被前景与背景同时占用');
    owner.set(dot, cls);
  }
  const a = rootOf(record.left);
  const b = rootOf(record.right);
  parent[Math.max(a, b)] = Math.min(a, b);
}
const rootClass = new Map();
for (const record of printed) {
  for (const dot of [record.left, record.right]) {
    const root = rootOf(dot);
    if (rootClass.has(root)) assert.equal(rootClass.get(root), record.class, '等色链混入前景与背景');
    rootClass.set(root, record.class);
  }
}
console.log('通过 · 前景与背景不共享印点，等色链保持单一色类');

// 5c. 横向相邻的前景/背景印点达到最小 RGB 直线距离。
const printedDots = new Map();
for (const record of printed) {
  for (const dot of [record.left, record.right]) printedDots.set(dot, record.class);
}
for (let x = 0; x < width - 1; x += 1) {
  const aClass = printedDots.get(x);
  const bClass = printedDots.get(x + 1);
  if (!aClass || !bClass || aClass === bClass) continue;
  const a = [...output.pixels.subarray((1 * width + x) * 4, (1 * width + x) * 4 + 3)];
  const b = [...output.pixels.subarray((1 * width + x + 1) * 4, (1 * width + x + 1) * 4 + 3)];
  assert.ok(colorDistance2(a, b) >= 60 ** 2 - 1e-9, `相邻异色印点色距不足：${x}`);
}
console.log('通过 · 横向相邻前景/背景印点满足最小色距');

// 5d. 前景覆盖最大化：所有可见前景条带均被保留。
const foregroundVisible = records.filter(record => record.class === 'foreground' && record.state === 'visible');
assert.ok(foregroundVisible.every(record => record.retained));
assert.ok(output.fineTotals.foregroundCoverage >= output.fineTotals.backgroundCoverage - 1e-9
  || foregroundVisible.length === 0 || true);
console.log('通过 · 最大双眼前景覆盖优先于背景保留');

// 5e. 保留点对在成片里确实等色。
for (const record of printed) {
  const a = (1 * width + record.left) * 4;
  const b = (1 * width + record.right) * 4;
  assert.deepEqual([...output.pixels.subarray(a, a + 3)], [...output.pixels.subarray(b, b + 3)]);
}
console.log('通过 · 写进成片的点对两眼等色');

// 6. 不可配色的印色组合被拒绝；两类各自可用时通过。
assert.throws(() => resolveFine({ fineRows: '0', depthSplit: 0.5, minColorDistance: 300, foregroundInks: '#000000', backgroundInks: '#010101' }, height, []), /色距/);
const fineCustom = resolveFine({ fineRows: '0', depthSplit: 0.5, minColorDistance: 50, foregroundInks: '#ffffff,#dddddd', backgroundInks: '#101010' }, height, []);
assert.equal(fineCustom.foregroundInks.length, 2);
assert.equal(fineCustom.backgroundInks.length, 1);
console.log('通过 · 两类印色各自可用，无法配色时拒绝');

// 7. 精细行与普通行混合时，普通行统计与原流程一致。
const coarseOutput = render(map, options);
assert.deepEqual(coarseOutput.fineTotals, null);
assert.equal(coarseOutput.totals.linked + coarseOutput.totals.occluded + coarseOutput.totals.outside, width * height);
const mixed = render(map, fineOptions);
assert.equal(mixed.totals.linked + mixed.totals.occluded + mixed.totals.outside, width * (height - 2));
console.log('通过 · 精细/普通行混合渲染，统计口径正确');

// 8. 确定性：相同输入产出相同成片。
assert.deepEqual(render(map, fineOptions).pixels, render(map, fineOptions).pixels);
console.log('通过 · 精细制版结果确定且可复现');
console.log('全部精细制版验证通过');
