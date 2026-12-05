import { geometry } from './geometry.js';
import { renderRow } from './row.js';
import { renderFineRow } from './fine-row.js';
import { resolveFine } from './fine-options.js';
import { counts } from './stats.js';
import { palettes } from './palette.js';
import { validateSize } from './dimensions.js';
export function render(map, options) {
  const { width, height, data } = map;
  validateSize(width, height);
  if (data.length !== width * height || data.some(value => !Number.isFinite(value) || value < 0 || value > 1)) throw new Error('深度数据须匹配尺寸并介于 0 与 1');
  if (!Object.hasOwn(palettes, options.palette) || !Number.isInteger(options.seed)) throw new Error('无效调色板或随机种子');
  const optics = geometry(width, options);
  const fine = options.fineRows && String(options.fineRows).trim()
    ? resolveFine(options, height, palettes[options.palette])
    : null;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const totals = counts([]);
  const fineTotals = fine ? { printed: 0, visibleDropped: 0, occluded: 0, outside: 0, foregroundCoverage: 0, backgroundCoverage: 0 } : null;
  const fineRows = fine ? fine.rows : [];
  for (let y = 0; y < height; y += 1) {
    const rowPixels = pixels.subarray(y * width * 4, (y + 1) * width * 4);
    const rowDepths = data.subarray(y * width, (y + 1) * width);
    if (fine && fine.rowSet.has(y)) {
      const plan = renderFineRow(rowDepths, y, optics, fine, options, rowPixels);
      for (const key of Object.keys(fineTotals)) fineTotals[key] += plan.stats[key] ?? 0;
    } else {
      const links = renderRow(rowDepths, y, optics, options, rowPixels);
      counts(links, totals);
    }
  }
  return { width, height, pixels, totals, fineTotals, fineRows, fine, optics };
}
