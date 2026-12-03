import { inspectRow } from '../domain/inspect.js';
import { drawScanline } from './scanline.js';
import { showProbe } from './probe.js';
export function updateInspection(elements, map, optics, point) {
  elements.row.max = map.height - 1;
  elements.column.max = map.width - 1;
  elements.row.value = point.row;
  elements.column.value = point.center;
  const links = inspectRow(map, point.row, optics);
  drawScanline(elements.scanline, links, point.center);
  showProbe(elements.probe, links[point.center], point.row);
}
