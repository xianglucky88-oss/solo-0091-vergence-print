import { inspectRow } from '../domain/inspect.js';
import { drawScanline } from './scanline.js';
import { showProbe } from './probe.js';
export function updateInspection(elements, map, optics, point, fine = null) {
  elements.row.max = map.height - 1;
  elements.column.max = map.width - 1;
  elements.row.value = point.row;
  elements.column.value = point.center;
  const records = inspectRow(map, point.row, optics, fine);
  drawScanline(elements.scanline, records, point.center);
  showProbe(elements.probe, records[point.center], point.row);
}
