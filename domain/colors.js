import { palettes } from './palette.js';
import { dotIndex } from './seed.js';
export function dotColor(root, y, options) {
  const palette = palettes[options.palette];
  return palette[dotIndex(options.seed, root, y) % palette.length];
}
