// 指定扫描行的精细制版入口：连续条带可见性 → 整点候选 → 前景优先选择与约束配色。
// 未被任何保留点对占用的印点取普通随机填充色，不计入前景/背景等色链。
import { fineVisibility } from './fine-visibility.js';
import { fineCandidates } from './fine-candidates.js';
import { selectFine } from './fine-select.js';
import { dotIndex } from './seed.js';
import { palettes } from './palette.js';

export function planFineRow(depths, y, optics, fine) {
  const visibility = fineVisibility(depths, optics);
  const records = fineCandidates(visibility);
  return selectFine(records, fine);
}

export function renderFineRow(depths, y, optics, fine, options, pixels) {
  const width = depths.length;
  const plan = planFineRow(depths, y, optics, fine);
  const palette = palettes[options.palette];
  for (let x = 0; x < width; x += 1) {
    const color = plan.dotInks[x] ?? palette[dotIndex(options.seed, x, y) % palette.length];
    pixels.set([...color, 255], x * 4);
  }
  return plan;
}
