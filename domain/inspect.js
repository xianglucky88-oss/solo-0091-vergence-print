import { scanLinks } from './links.js';
export function inspectRow(map, row, geometry) {
  const offset = row * map.width;
  return scanLinks(map.data.subarray(offset, offset + map.width), geometry);
}
