import { validateSize } from './dimensions.js';
import { geometry } from './geometry.js';
import { palettes } from './palette.js';
import { scanCylinderRow, wrapColumn } from './cylinder.js';
import {
  validateLampOrder,
  enumerateSelections,
  seamLayout,
  classifyLink,
  compareSelections,
} from './seams.js';
import { pixelGroups } from './union.js';
import { dotColor } from './colors.js';

const WHITE = [255, 255, 255, 255];

function assertMap(map) {
  const { width, height, data } = map;
  validateSize(width, height);
  if (data.length !== width * height
    || data.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error('深度数据须匹配尺寸并介于 0 与 1');
  }
}

function assertOptions(options) {
  if (!options || !Object.hasOwn(palettes, options.palette) || !Number.isInteger(options.seed)) {
    throw new Error('无效调色板或随机种子');
  }
}

/**
 * 闭合灯罩制版主入口。
 *
 * @param {{width:number,height:number,data:Float32Array}} map 灰度深度图（亮处近）
 * @param {object} order 粘缝工单（候选起列、共同缝宽、片数、有效印宽上下限、保护源点）
 * @param {object} options 沿用平面入口的 { period, relief, seed, palette }
 * @returns {{ok:true, plate:object, rankings:array} | {ok:false, reason:string, order:object}}
 *
 * 无合格方案时返回 ok:false 与说明，不产出新版；调用方应保留上一次成功印版。
 */
export function planLamp(map, orderInput, options) {
  assertMap(map);
  assertOptions(options);
  const { width, height } = map;
  const optics = geometry(width, options);
  const order = validateLampOrder(width, height, orderInput);

  const scans = [];
  for (let row = 0; row < height; row += 1) {
    scans.push(scanCylinderRow(dataRow(map, row), optics));
  }

  const protectionWeight = new Map(
    order.protection.map(point => [`${point.row}:${point.x}`, point.weight]),
  );

  const plans = [];
  for (const ticketIndices of enumerateSelections(order.candidates.length, order.pieces)) {
    const starts = ticketIndices.map(index => order.candidates[index]);
    const layout = seamLayout(starts, order.seamWidth, width);
    const widths = layout.pieces.map(piece => piece.width);
    // 缝带重叠（有效宽为负）或任一片宽度越界都不是合格方案；上下限取等。
    if (widths.some(widthValue => widthValue < 0)) continue;
    if (!widths.every(widthValue => widthValue >= order.minWidth && widthValue <= order.maxWidth)) continue;

    const rowLinks = [];
    let pairs = 0;
    let protectedWeightSum = 0;
    for (let row = 0; row < height; row += 1) {
      const links = scans[row].map(link => classifyLink(link, layout));
      for (const link of links) {
        if (!link.survives) continue;
        pairs += 1;
        protectedWeightSum += protectionWeight.get(`${row}:${link.center}`) ?? 0;
      }
      rowLinks.push(links);
    }

    plans.push({
      ticketIndices: ticketIndices.slice(),
      starts,
      layout,
      widths,
      pairs,
      protectedWeight: protectedWeightSum,
      rowLinks,
    });
  }

  if (plans.length === 0) {
    return {
      ok: false,
      reason: `未找到满足片数和印宽的方案：需 ${order.pieces} 片、每片有效印宽 ${order.minWidth}–${order.maxWidth}（含端点）、共同缝宽 ${order.seamWidth}`,
      order,
      optics,
    };
  }

  plans.sort(compareSelections);
  const best = plans[0];
  const plate = buildPlate(map, order, options, optics, best);
  return {
    ok: true,
    plate,
    rankings: plans.map(plan => ({
      ticketIndices: plan.ticketIndices.slice(),
      starts: plan.starts.slice(),
      widths: plan.widths.slice(),
      pairs: plan.pairs,
      protectedWeight: plan.protectedWeight,
    })),
  };
}

function dataRow(map, row) {
  const offset = row * map.width;
  return map.data.subarray(offset, offset + map.width);
}

function buildPlate(map, order, options, optics, best) {
  const { width, height } = map;
  // PNG 第一列取工单序号最早的已选候选起列，随后沿列号递增顺整圈排布。
  const anchorTicketIndex = best.ticketIndices[0];
  const anchorStart = order.candidates[anchorTicketIndex];
  const pngOriginal = new Int32Array(width);
  const originalPng = new Int32Array(width);
  for (let column = 0; column < width; column += 1) {
    const pngColumn = wrapColumn(column - anchorStart, width);
    originalPng[column] = pngColumn;
    pngOriginal[pngColumn] = column;
  }

  // 按实际保住的对串等色链：只有通过缝带与同片约束的链接参与并查集，
  // 链根（= 链内最小原图横坐标）决定配色；独立点根为自身，即按原图坐标配色。
  const roots = [];
  const originalPixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    const groups = pixelGroups(width);
    for (const link of best.rowLinks[row]) {
      if (link.survives) groups.join(link.left, link.right);
    }
    const rowRoots = new Int32Array(width);
    for (let column = 0; column < width; column += 1) {
      const root = groups.root(column);
      rowRoots[column] = root;
      const color = dotColor(root, row, options);
      const offset = (row * width + column) * 4;
      originalPixels.set([color[0], color[1], color[2], 255], offset);
    }
    roots.push(rowRoots);
  }

  // 送印 PNG 仍为原尺寸，仅按锚点旋转列序；缝带列实际留纯白。
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let row = 0; row < height; row += 1) {
    for (let pngColumn = 0; pngColumn < width; pngColumn += 1) {
      const originalColumn = pngOriginal[pngColumn];
      const target = (row * width + pngColumn) * 4;
      if (best.layout.seamColumns.has(originalColumn)) {
        pixels.set(WHITE, target);
      } else {
        const source = (row * width + originalColumn) * 4;
        pixels.set(originalPixels.subarray(source, source + 4), target);
      }
    }
  }

  return {
    width,
    height,
    pixels,
    originalPixels,
    roots,
    order,
    options,
    optics,
    layout: best.layout,
    rowLinks: best.rowLinks,
    mapping: { anchorTicketIndex, anchorStart, pngOriginal, originalPng },
    selected: best.ticketIndices.map(ticketIndex => ({
      ticketIndex,
      start: order.candidates[ticketIndex],
    })),
    totals: {
      pieces: order.pieces,
      seamWidth: order.seamWidth,
      pairs: best.pairs,
      protectedWeight: best.protectedWeight,
      rowPairs: best.rowLinks.map(links => links.filter(link => link.survives).length),
    },
  };
}

/**
 * 有状态的制版工房：失败时保留上一次成功印版，便于界面直接取用。
 */
export class LampPress {
  constructor() {
    this.lastPlate = null;
    this.lastResult = null;
  }

  generate(map, order, options) {
    const result = planLamp(map, order, options);
    if (result.ok) {
      this.lastResult = result;
      this.lastPlate = result.plate;
    }
    return result;
  }
}
