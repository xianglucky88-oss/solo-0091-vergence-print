import { scanLinks } from './links.js';
import { pixelGroups } from './union.js';
import { dotColor } from './colors.js';
export function renderRow(depths, y, geometry, options, pixels) {
  const links = scanLinks(depths, geometry);
  const groups = pixelGroups(depths.length);
  for (const link of links) if (link.state === 'linked') groups.join(link.left, link.right);
  for (let x = 0; x < depths.length; x += 1) {
    const color = dotColor(groups.root(x), y, options);
    pixels.set([...color, 255], x * 4);
  }
  return links;
}
