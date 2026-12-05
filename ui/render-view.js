import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';
import { draw } from './canvas-view.js';
import { showTotals, showFineTotals } from './status.js';
export function updateViews(elements, map, options) {
  const output = render(map, options);
  draw(elements.print, output.pixels, map.width, map.height);
  draw(elements.depth, depthPixels(map), map.width, map.height);
  showTotals(elements.totals, output);
  if (output.fineTotals) showFineTotals(elements.fine, output.fineTotals, output.fineRows);
  else elements.fine.textContent = '';
  elements.ruler.textContent = `${map.width} × ${map.height} · 参考间距 ${output.optics.period}px${output.fine ? ` · 精细行 ${output.fineRows.length} 行` : ''}`;
  return { optics: output.optics, fine: output.fine };
}
