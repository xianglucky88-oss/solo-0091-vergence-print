import { scanLinks } from './links.js';
import { pixelGroups } from './union.js';
import { dotColor } from './colors.js';
import { geometry } from './geometry.js';

export const INK_LUMINANCE = 128;

export function colorInk(color) {
  const luminance = 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2];
  return luminance < INK_LUMINANCE ? 1 : 0;
}

export function stereoChains(map, options) {
  const { width, height, data } = map;
  if (data.length !== width * height) throw new Error('深度数据须匹配尺寸');
  // Chains are numbered in reading order: rows top-down, then columns left-to-right.
  // This ordering is what "画面读序" means for later tie-breaks.
  const optics = geometry(width, options);
  const chainOf = new Int32Array(width * height).fill(-1);
  const chainCells = [];
  const chainInk = [];
  for (let y = 0; y < height; y += 1) {
    const depths = data.subarray(y * width, (y + 1) * width);
    const links = scanLinks(depths, optics);
    const groups = pixelGroups(width);
    for (const link of links) if (link.state === 'linked') groups.join(link.left, link.right);
    const rootChain = new Map();
    for (let x = 0; x < width; x += 1) {
      const root = groups.root(x);
      if (!rootChain.has(root)) {
        const id = chainCells.length;
        rootChain.set(root, id);
        chainCells.push([]);
        chainInk.push(colorInk(dotColor(root, y, options)));
      }
      const id = rootChain.get(root);
      const cell = y * width + x;
      chainOf[cell] = id;
      chainCells[id].push(cell);
    }
  }
  return { width, height, chainOf, chainCells, chainInk, optics };
}
