import { geometry } from './geometry.js';
import { renderRow } from './row.js';
import { counts } from './stats.js';
import { palettes } from './palette.js';
import { validateSize } from './dimensions.js';
export function render(map, options) {
  const { width, height, data } = map;
  validateSize(width, height);
  if (data.length !== width * height || data.some(value => !Number.isFinite(value) || value < 0 || value > 1)) throw new Error('深度数据须匹配尺寸并介于 0 与 1');
  if (!Object.hasOwn(palettes, options.palette) || !Number.isInteger(options.seed)) throw new Error('无效调色板或随机种子');
  const optics = geometry(width, options);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const totals = counts([]);
  for (let y = 0; y < height; y += 1) {
    const links = renderRow(data.subarray(y * width, (y + 1) * width), y, optics, options, pixels.subarray(y * width * 4, (y + 1) * width * 4));
    counts(links, totals);
  }
  return { width, height, pixels, totals, optics };
}
