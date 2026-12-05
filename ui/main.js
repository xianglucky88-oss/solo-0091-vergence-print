import { sampleDepth } from '../domain/sample.js';
import { depthMap } from '../domain/depth.js';
import { elements } from './elements.js';
import { readOptions, limitPeriod } from './controls.js';
import { loadDepth } from './import-image.js';
import { positionAt } from './position.js';
import { updateViews } from './render-view.js';
import { updateInspection } from './inspection-view.js';
import { exportPng } from './export.js';
import { initLampPanel } from './lamp-panel.js';

let map = sampleDepth();
let ticket = 0;
let optics;
let point = { row: 160, center: 320 };
const redrawProbe = () => updateInspection(elements, map, optics, point);
const notify = message => { elements.error.textContent = message; };
function drawMap() {
  optics = updateViews(elements, map, readOptions(elements.form));
  redrawProbe();
  notify('');
}
function switchMap(next) {
  limitPeriod(elements.form, next.width);
  map = next;
  point = { row: Math.floor(map.height / 2), center: Math.floor(map.width / 2) };
  drawMap();
}
elements.form.addEventListener('submit', event => {
  event.preventDefault();
  try { drawMap(); } catch (error) { notify(error.message); }
});
elements.file.addEventListener('change', async () => {
  const file = elements.file.files[0];
  if (!file) return;
  elements.file.value = '';
  const request = ++ticket;
  try {
    const next = await loadDepth(file);
    if (request === ticket) {
      if (!elements.form.reportValidity()) return;
      switchMap(next);
    }
  } catch (error) { if (request === ticket) notify(error.message); }
});
elements.demo.addEventListener('click', () => {
  ++ticket;
  elements.form.reset();
  switchMap(sampleDepth());
});
for (const canvas of [elements.print, elements.depth]) canvas.addEventListener('click', event => {
  point = positionAt(event, canvas);
  redrawProbe();
});
for (const input of [elements.row, elements.column]) input.addEventListener('input', () => {
  point = { row: elements.row.valueAsNumber, center: elements.column.valueAsNumber };
  redrawProbe();
});
elements.download.addEventListener('click', () => exportPng(elements.print, notify));
switchMap(map);

initLampPanel({
  getMap: () => map,
  getOptions: () => readOptions(elements.form),
  loadAcceptanceFixture: () => {
    const fixture = depthMap(64, 1, x => (x === 1 ? 1 : 0));
    elements.form.elements.period.value = 12;
    elements.form.elements.relief.value = 25;
    elements.form.elements.seed.value = 193;
    elements.form.elements.palette.value = 'mono';
    switchMap(fixture);
  },
});
