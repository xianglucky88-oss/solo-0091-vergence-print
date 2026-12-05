import { geometry } from './geometry.js';
import { palettes } from './palette.js';
import { validateSize } from './dimensions.js';
import { pixelGroups } from './union.js';
import { dotIndex } from './seed.js';
import { validatePlateInput } from './mixed-plate.js';
import { mixedVisibility } from './mixed-visibility.js';
import { resolveMixedConflicts } from './mixed-conflict.js';

function mixedCounts(requests) {
  return requests.reduce((totals, request) => {
    if (request.state === 'retained') totals.retained += 1;
    else totals[request.state] += 1;
    return totals;
  }, { retained: 0, occluded: 0, outside: 0, conflict: 0 });
}

export function inspectMixedPlate(map, options, markers, pins) {
  validateSize(map.width, map.height);
  const { width, height, data } = map;
  if (data.length !== width * height || data.some(value => !Number.isFinite(value) || value < 0 || value > 1)) throw new Error('深度数据须匹配尺寸并介于 0 与 1');
  if (!Object.hasOwn(palettes, options.palette) || !Number.isInteger(options.seed)) throw new Error('无效调色板或随机种子');
  const optics = geometry(width, options);
  validatePlateInput(map, options, markers, pins, palettes);
  const checked = mixedVisibility(map, optics, markers);
  const decisions = resolveMixedConflicts(checked, pins, width);
  const byOrder = new Map(decisions.map(request => [request.order, request]));
  return checked.map(request => byOrder.get(request.order) ?? request);
}

export function renderMixedPlate(map, options, markers, pins) {
  const { width, height, data } = map;
  const optics = geometry(width, options);
  const requests = inspectMixedPlate(map, options, markers, pins);
  const groups = pixelGroups(width * height);
  for (const request of requests) {
    if (request.state === 'retained') groups.join(request.leftIndex, request.rightIndex);
  }

  const rootColor = new Map();
  for (const pin of pins) rootColor.set(groups.root(pin.y * width + pin.x), [...pin.color]);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const palette = palettes[options.palette];
  for (let index = 0; index < width * height; index += 1) {
    const root = groups.root(index);
    const color = rootColor.get(root) ?? palette[dotIndex(options.seed, root % width, Math.floor(root / width)) % palette.length];
    pixels.set([...color, 255], index * 4);
  }

  return { width, height, pixels, optics, requests, totals: mixedCounts(requests) };
}
