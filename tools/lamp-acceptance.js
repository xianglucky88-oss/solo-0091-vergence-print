import assert from 'node:assert/strict';
import { depthMap } from '../domain/depth.js';
import { planLamp, LampPress } from '../domain/lamp.js';
import { inspectLampPoint, formatLampInspection } from '../domain/lamp-inspect.js';

// 工单验收固定素材：宽 64、高一，横坐标从零算；间距 12、深度幅度 1/4、
// 种子 193、现有灰阶（mono）；只有源点 1 的深度为 1，其余为零。
export function acceptanceMap() {
  return depthMap(64, 1, x => (x === 1 ? 1 : 0));
}

export const acceptanceOptions = Object.freeze({
  period: 12,
  relief: 0.25,
  seed: 193,
  palette: 'mono',
});

const protection16 = [
  { x: 1, weight: 2 },
  { x: 6, weight: 1 },
];

function rgba(pixels, width, x, y = 0) {
  const offset = (y * width + x) * 4;
  return [pixels[offset], pixels[offset + 1], pixels[offset + 2], pixels[offset + 3]];
}

function whitePngColumns(plate) {
  const columns = [];
  for (let x = 0; x < plate.width; x += 1) {
    const offset = x * 4; // 单行 PNG
    if (plate.pixels[offset] === 255 && plate.pixels[offset + 1] === 255 && plate.pixels[offset + 2] === 255) {
      columns.push(x);
    }
  }
  return columns;
}

function checkScenarioOne(map) {
  const order = {
    candidates: [58, 35, 29, 61, 0],
    seamWidth: 1,
    pieces: 2,
    minWidth: 27,
    maxWidth: 35,
    protection: protection16,
  };
  const result = planLamp(map, order, acceptanceOptions);
  assert.equal(result.ok, true, '场景一应有合格方案');
  const plate = result.plate;

  assert.deepEqual(plate.selected.map(item => item.ticketIndex), [0, 2], '场景一选中工单序号 0、2');
  assert.deepEqual(plate.selected.map(item => item.start), [58, 29], '场景一应选起列 58 和 29');
  assert.deepEqual(plate.layout.pieces.map(piece => piece.width).sort((a, b) => a - b), [28, 34], '两片有效宽 28 与 34');
  assert.equal(plate.totals.pairs, 37, '场景一共保住 37 对');
  assert.equal(plate.totals.protectedWeight, 3, '保护权重和为 2+1=3');

  // 源点一的印点在原图列 61 与 6，同片且同色。
  const source1 = inspectLampPoint(plate, 0, 1);
  assert.equal(source1.status, 'paired');
  assert.deepEqual([source1.left.position, source1.right.position].sort((a, b) => a - b), [6, 61]);
  assert.equal(source1.left.pieceId, source1.right.pieceId, '源点一两印点同片');
  assert.deepEqual(rgba(plate.pixels, plate.width, plate.mapping.originalPng[61]),
    rgba(plate.pixels, plate.width, plate.mapping.originalPng[6]), '源点一两印点同色');

  // 源点三的左眼仍被源点一在同列 61 的更近表面挡住。
  const source3 = inspectLampPoint(plate, 0, 3);
  assert.equal(source3.status, 'occluded');
  assert.equal(source3.occlusion.leftBlocker?.source, 1, '源点三左眼被源点一挡住');
  assert.equal(source3.occlusion.leftBlocker?.position, 61);
  assert.equal(source3.occlusion.leftBlocker?.depth, 1);
  assert.equal(source3.occlusion.rightBlocker, null);
  assert.match(formatLampInspection(source3), /左眼同位 @原列 61 被源点 1/);

  // 两条白缝在 PNG 第 0 与第 35 列。
  assert.deepEqual(whitePngColumns(plate), [0, 35], 'PNG 白缝位于第 0、35 列');
  assert.deepEqual(rgba(plate.pixels, plate.width, 0), [255, 255, 255, 255]);
  assert.deepEqual(rgba(plate.pixels, plate.width, 35), [255, 255, 255, 255]);
  assert.equal(plate.mapping.pngOriginal[0], 58);
  assert.equal(plate.mapping.pngOriginal[35], 29);

  // 原图印点十二印灰阶 240（链根为 0）。
  assert.deepEqual(rgba(plate.originalPixels, plate.width, 12), [240, 240, 240, 255]);
  assert.equal(plate.roots[0][12], 0);
  assert.equal(plate.pixels.length, 64 * 1 * 4, 'PNG 仍为原尺寸 64×1');

  // 确定性：同工单同参数重复生成字节一致。
  assert.deepEqual(planLamp(map, order, acceptanceOptions).plate.pixels, plate.pixels);
  return plate;
}

function checkScenarioTwo(map) {
  // 移除源点一的保护（保留其深度 1），源点六权重 1 仍在。
  const order = {
    candidates: [58, 35, 29, 61, 0],
    seamWidth: 1,
    pieces: 2,
    minWidth: 27,
    maxWidth: 35,
    protection: [{ x: 6, weight: 1 }],
  };
  const result = planLamp(map, order, acceptanceOptions);
  assert.equal(result.ok, true);
  const plate = result.plate;
  assert.deepEqual(plate.selected.map(item => item.ticketIndex), [2, 3], '场景二改选工单序号 2、3');
  assert.deepEqual(plate.selected.map(item => item.start), [29, 61], '场景二应改选 29 和 61');
  assert.deepEqual(plate.layout.pieces.map(piece => piece.width).sort((a, b) => a - b), [31, 31]);
  assert.equal(plate.totals.pairs, 38, '场景二共保住 38 对');
  assert.equal(plate.totals.protectedWeight, 1);
  assert.deepEqual(whitePngColumns(plate), [0, 32], '锚点 29 时白缝在 PNG 0、32');
}

function checkScenarioThree(map) {
  // 恢复保护，候选只留零和二十九（保留原工单相对顺序：29 在 0 之前）。
  const order = {
    candidates: [29, 0],
    seamWidth: 1,
    pieces: 2,
    minWidth: 27,
    maxWidth: 35,
    protection: protection16,
  };
  const result = planLamp(map, order, acceptanceOptions);
  assert.equal(result.ok, true);
  const plate = result.plate;
  assert.deepEqual(plate.selected.map(item => item.start), [29, 0]);
  assert.deepEqual(plate.layout.pieces.map(piece => piece.width).sort((a, b) => a - b), [28, 34]);
  assert.equal(plate.totals.protectedWeight, 0, '源点一、六均未保住，保护权重和为 0');

  const source1 = inspectLampPoint(plate, 0, 1);
  assert.equal(source1.status, 'split', '源点一两印点均未落缝却分属两片');
  assert.equal(source1.left.inSeam, false);
  assert.equal(source1.right.inSeam, false);
  assert.notEqual(source1.left.pieceId, source1.right.pieceId);
  assert.match(formatLampInspection(source1), /分属两片/);

  const source6 = inspectLampPoint(plate, 0, 6);
  assert.equal(source6.status, 'seam', '源点六因一端入缝不能成对');
  assert.equal(source6.link.inSeamLeft, true, '源点六左端 @0 落入起列 0 的缝带');
  assert.equal(source6.left.seamStart, 0);

  // 候选按题面语序 [0,29] 时锚点随之变为 0，事实结论不变。
  const reordered = planLamp(map, { ...order, candidates: [0, 29] }, acceptanceOptions);
  assert.equal(reordered.ok, true);
  assert.deepEqual(whitePngColumns(reordered.plate), [0, 29]);
  assert.equal(inspectLampPoint(reordered.plate, 0, 1).status, 'split');
  assert.equal(inspectLampPoint(reordered.plate, 0, 6).status, 'seam');
}

function checkScenarioFour(map) {
  const order = {
    candidates: [61, 0],
    seamWidth: 1,
    pieces: 1,
    minWidth: 63,
    maxWidth: 63,
    protection: protection16,
  };
  const result = planLamp(map, order, acceptanceOptions);
  assert.equal(result.ok, true);
  const plate = result.plate;
  assert.deepEqual(plate.selected.map(item => item.ticketIndex), [1], '场景四应选候选零（工单序号 1）');
  assert.deepEqual(plate.selected.map(item => item.start), [0]);
  assert.deepEqual(plate.layout.pieces.map(piece => piece.width), [63], '一片有效宽 63');
  assert.equal(plate.totals.pairs, 60);
  assert.equal(plate.totals.protectedWeight, 2, '选 0 时源点一保住（权重 2），源点六入缝');
  assert.deepEqual(whitePngColumns(plate), [0]);

  const source1 = inspectLampPoint(plate, 0, 1);
  assert.equal(source1.status, 'paired', '源点一恢复出对');
  assert.equal(source1.left.pieceId, source1.right.pieceId);
  const source3 = inspectLampPoint(plate, 0, 3);
  assert.equal(source3.status, 'occluded');
  assert.equal(source3.occlusion.leftBlocker?.source, 1, '源点三照旧被源点一挡住');
  assert.deepEqual(rgba(plate.originalPixels, plate.width, 12), [174, 174, 174, 255], '原图印点十二印灰阶 174');
  assert.equal(plate.roots[0][12], 4);
}

function checkNoPlanAndRetention(map) {
  const impossible = {
    candidates: [58, 35, 29, 61, 0],
    seamWidth: 1,
    pieces: 2,
    minWidth: 60,
    maxWidth: 63,
    protection: [],
  };
  const failed = planLamp(map, impossible, acceptanceOptions);
  assert.equal(failed.ok, false);
  assert.match(failed.reason, /未找到满足片数和印宽的方案/);

  // 缝带重叠也无合格方案：宽 40 的两条缝在 64 周长上必然重叠。
  const overlapping = planLamp(map, {
    candidates: [0, 32], seamWidth: 40, pieces: 2, minWidth: 1, maxWidth: 64,
  }, acceptanceOptions);
  assert.equal(overlapping.ok, false);
  assert.match(overlapping.reason, /未找到满足片数和印宽的方案/);

  // 有状态工房：失败后保留上次成功印版。
  const press = new LampPress();
  const good = press.generate(map, {
    candidates: [61, 0], seamWidth: 1, pieces: 1, minWidth: 63, maxWidth: 63, protection: protection16,
  }, acceptanceOptions);
  assert.equal(good.ok, true);
  const retained = press.lastPlate;
  const bad = press.generate(map, impossible, acceptanceOptions);
  assert.equal(bad.ok, false);
  assert.equal(press.lastPlate, retained, '无合格方案时保留上次成功印版');
  assert.ok(press.lastPlate.pixels);
}

function checkSequenceTieBreak(map) {
  // 不设保护、只比对数时，工单序号元组逐位比较：[1,4]（候选 35、0）
  // 优于 [2,3]（29、61）与 [2,4]（29、0），即使后者对数相同。
  const result = planLamp(map, {
    candidates: [58, 35, 29, 61, 0],
    seamWidth: 1, pieces: 2, minWidth: 27, maxWidth: 35, protection: [],
  }, acceptanceOptions);
  assert.equal(result.ok, true);
  assert.deepEqual(result.plate.selected.map(item => item.ticketIndex), [1, 4]);
  assert.deepEqual(result.plate.selected.map(item => item.start), [35, 0]);
  const tied = result.rankings.filter(plan => plan.pairs === 38).map(plan => plan.ticketIndices);
  assert.deepEqual(tied, [[1, 4], [2, 3], [2, 4]]);
}

function checkCrossingBandsAndPersistentOcclusion(map) {
  // 缝带从起列递增并越过原图右边：W=64、宽 4、起列 62 -> 覆盖 62,63,0,1，单片宽 60。
  const crossing = planLamp(map, {
    candidates: [62], seamWidth: 4, pieces: 1, minWidth: 60, maxWidth: 60, protection: [],
  }, acceptanceOptions);
  assert.equal(crossing.ok, true);
  const crossed = crossing.plate;
  assert.deepEqual(crossed.layout.bands[0].columns, [62, 63, 0, 1]);
  assert.deepEqual(crossed.layout.pieces[0].width, 60);
  for (let pngColumn = 0; pngColumn < 4; pngColumn += 1) {
    assert.deepEqual(rgba(crossed.pixels, 64, pngColumn), [255, 255, 255, 255], '越过右边的缝带在 PNG 开头连续纯白');
  }
  assert.equal(crossed.mapping.pngOriginal[4], 2, '旋转映射在折回后继续');
  assert.equal(inspectLampPoint(crossed, 0, 1).status, 'paired', '源点一两印点 61、6 均在单片 2–61 内');

  // 即使源点一在选缝后因端点入缝而不出对（缝在 61），源点三的左眼仍被源点一挡住。
  const seamAt61 = planLamp(map, {
    candidates: [61], seamWidth: 1, pieces: 1, minWidth: 63, maxWidth: 63, protection: [],
  }, acceptanceOptions);
  assert.equal(seamAt61.ok, true);
  const plate61 = seamAt61.plate;
  assert.equal(inspectLampPoint(plate61, 0, 1).status, 'seam', '源点一左点 @61 入缝，自身不出对');
  const source3 = inspectLampPoint(plate61, 0, 3);
  assert.equal(source3.status, 'occluded');
  assert.equal(source3.occlusion.leftBlocker?.source, 1, '不出对的源点一照样遮挡源点三');
  assert.equal(source3.occlusion.leftBlocker?.position, 61);
  const source1 = inspectLampPoint(plate61, 0, 1);
  assert.equal(source1.occlusion.leftBlocker, null, '源点一仍拥有左眼同位 61 的最近归属');
  assert.equal(source1.link.ownerLeft, 1);
}

export function verifyLampAcceptance() {
  const map = acceptanceMap();
  checkScenarioOne(map);
  console.log('通过 · 灯罩验收一：选 58/29，宽 34/28，保住 37 对、权重 3，白缝 PNG 0/35，x12 灰 240');
  checkScenarioTwo(map);
  console.log('通过 · 灯罩验收二：移除源点一保护后改选 29/61，保住 38 对');
  checkScenarioThree(map);
  console.log('通过 · 灯罩验收三：候选仅 0/29 时源点一分片、源点六入缝均不成对');
  checkScenarioFour(map);
  console.log('通过 · 灯罩验收四：一片宽 63 选 0，源点一恢复出对，源点三被挡，x12 灰 174');
  checkNoPlanAndRetention(map);
  console.log('通过 · 无合格方案给出说明并保留上次成功印版；重叠缝带被拒');
  checkSequenceTieBreak(map);
  console.log('通过 · 同分同对数时按工单序号元组首个不同序号定胜负');
  checkCrossingBandsAndPersistentOcclusion(map);
  console.log('通过 · 缝带可越过原图右边绕回；不出对的来源仍参与整圈遮挡');
  return map;
}
