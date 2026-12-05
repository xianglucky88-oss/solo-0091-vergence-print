import { sampleDepth } from '../domain/sample.js';
import { elements } from './elements.js';
import { readOptions, limitPeriod } from './controls.js';
import { loadDepth } from './import-image.js';
import { positionAt } from './position.js';
import { updateViews } from './render-view.js';
import { updateInspection } from './inspection-view.js';
import { exportPng } from './export.js';

let map = sampleDepth();
let ticket = 0;
let optics;
let fine = null;
let point = { row: 160, center: 320 };
const redrawProbe = () => updateInspection(elements, map, optics, point, fine);
const notify = message => { elements.error.textContent = message; };
function drawMap() {
  const next = updateViews(elements, map, readOptions(elements.form));
  optics = next.optics;
  fine = next.fine;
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
