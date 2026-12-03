import { render } from '../domain/render.js';
import { depthPixels } from '../domain/depth-preview.js';
import { draw } from './canvas-view.js';
import { showTotals } from './status.js';
export function updateViews(elements, map, options) {
  const output = render(map, options);
  draw(elements.print, output.pixels, map.width, map.height);
  draw(elements.depth, depthPixels(map), map.width, map.height);
  showTotals(elements.totals, output.totals);
  elements.ruler.textContent = `${map.width} × ${map.height} · 参考间距 ${output.optics.period}px`;
  return output.optics;
}
