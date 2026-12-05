import { sampleDepth } from '../domain/sample.js';
import { elements } from './elements.js';
import { readOptions, limitPeriod } from './controls.js';
import { loadDepth } from './import-image.js';
import { positionAt } from './position.js';
import { updateViews } from './render-view.js';
import { updateInspection } from './inspection-view.js';
import { exportPng } from './export.js';
import { stereoChains } from '../domain/chain-map.js';
import { solveReink } from '../domain/reink.js';
import { showPaper } from './paper-view.js';
import { showReport, paintRegions, paintChains, refreshChainMarkers } from './reink-report.js';

let map = sampleDepth();
let ticket = 0;
let optics;
let chains = null;
let point = { row: 160, center: 320 };
let state = emptyState();
let result = null;

function emptyState() {
  return { chosen: new Set(), regions: [], calibration: null, disabledRegion: null, skipAlternation: false };
}

const notify = message => { elements.error.textContent = message; };
const redrawProbe = () => updateInspection(elements, map, optics, point);

function solve() {
  if (!chains) return;
  try {
    result = solveReink({
      width: chains.width,
      height: chains.height,
      chainOf: chains.chainOf,
      chainInk: chains.chainInk,
      chainCells: chains.chainCells,
      allowed: [...state.chosen],
      regions: state.regions,
      calibration: state.calibration,
      relax: state.skipAlternation ? { skipAlternation: true } : state.disabledRegion === null ? {} : { skipRegion: state.disabledRegion },
      nodeLimit: 200000,
      timeLimitMs: 1500,
    });
    showPaper(elements, result, chains.width, chains.height);
    showReport(elements, result);
    refreshChainMarkers(elements, result);
    notify('');
  } catch (error) {
    result = null;
    showPaper(elements, null, chains.width, chains.height);
    elements.reinkReport.textContent = error.message;
  }
}

function drawMap() {
  optics = updateViews(elements, map, readOptions(elements.form));
  chains = stereoChains(map, readOptions(elements.form));
  state = emptyState();
  // default to letting the operator recolour every chain; narrowing is explicit
  state.chosen = new Set(chains.chainCells.map((_, id) => id));
  paintChains(elements, chains, state);
  paintRegions(elements, state);
  solve();
  redrawProbe();
  notify('');
}

function switchMap(next) {
  limitPeriod(elements.form, next.width);
  map = next;
  point = { row: Math.floor(map.height / 2), center: Math.floor(map.width / 2) };
  drawMap();
}

function setAllChains(selected) {
  state.chosen = selected ? new Set(chains.chainCells.map((_, id) => id)) : new Set();
  paintChains(elements, chains, state);
  solve();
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
elements.chainsAll.addEventListener('click', () => setAllChains(true));
elements.chainsNone.addEventListener('click', () => setAllChains(false));
elements.chainPicker.addEventListener('change', event => {
  const target = event.target;
  if (!target.dataset.chain) return;
  const id = Number(target.dataset.chain);
  if (target.checked) state.chosen.add(id);
  else state.chosen.delete(id);
  solve();
});
elements.regionForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    state.regions.push({
      x0: elements.regionX0.valueAsNumber,
      y0: elements.regionY0.valueAsNumber,
      x1: elements.regionX1.valueAsNumber,
      y1: elements.regionY1.valueAsNumber,
      min: elements.regionMin.valueAsNumber,
      max: elements.regionMax.valueAsNumber,
    });
    paintRegions(elements, state);
    solve();
  } catch (error) { notify(error.message); }
});
elements.regionList.addEventListener('click', event => {
  const index = event.target.dataset.region;
  if (index === undefined) return;
  state.regions.splice(Number(index), 1);
  if (state.disabledRegion === null) { /* unchanged */ }
  else if (Number(index) === state.disabledRegion) state.disabledRegion = null;
  else if (Number(index) < state.disabledRegion) state.disabledRegion -= 1;
  paintRegions(elements, state);
  solve();
});
elements.regionList.addEventListener('change', event => {
  const index = event.target.dataset.disableRegion;
  if (index === undefined) return;
  const value = Number(index);
  state.disabledRegion = event.target.checked ? value : null;
  if (state.disabledRegion !== null) {
    state.skipAlternation = false;
    elements.relaxCalib.checked = false;
  }
  paintRegions(elements, state);
  solve();
});
elements.calibForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const points = elements.calibPoints.value.split(/\n/).map(line => line.trim()).filter(Boolean).map(line => {
      const [x, y] = line.split(/[, ]+/).map(Number);
      if (!Number.isInteger(x) || !Number.isInteger(y)) throw new Error(`无法解析校准点：${line}`);
      return [x, y];
    });
    if (!points.length) throw new Error('请至少填写一个校准点');
    state.calibration = { start: elements.calibStart.value, points };
    solve();
  } catch (error) { notify(error.message); }
});
elements.relaxCalib.addEventListener('change', () => {
  state.skipAlternation = elements.relaxCalib.checked;
  if (state.skipAlternation) state.disabledRegion = null;
  paintRegions(elements, state);
  solve();
});
elements.download.addEventListener('click', () => {
  if (result && result.feasible) exportPng(elements.plate, notify);
  else notify('当前没有可行的落墨版可导出');
});
switchMap(map);
