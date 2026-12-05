import { scanLinks } from './links.js';
import { planFineRow } from './fine-row.js';

export function inspectRow(map, row, optics, fine = null) {
  const offset = row * map.width;
  const depths = map.data.subarray(offset, offset + map.width);
  if (fine && fine.rowSet.has(row)) {
    const plan = planFineRow(depths, row, optics, fine);
    return plan.records.map(record => ({
      ...record,
      mode: 'fine',
      class: plan.classOf(record.depth),
    }));
  }
  return scanLinks(depths, optics).map(link => ({ ...link, mode: 'coarse' }));
}
