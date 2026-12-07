import { elements as mainElements } from './elements.js';
import { limitPeriod } from './controls.js';
import { decodeCycleFrame } from '../domain/cycle-import.js';
import { solveCycle } from '../domain/cycle.js';
import {
  acceptanceRgbaFrames,
  acceptanceMarkers,
  acceptanceOptions,
} from '../domain/cycle-scenario.js';
import { positionAt } from './position.js';
import {
  renderCycleView,
  renderFrameOnly,
  renderTransitionOnly,
} from './cycle-view.js';
import { downloadCycleFramePng } from './cycle-export.js';

const $ = id => document.getElementById(id);

function collectElements() {
  return {
    form: $('cycle-form'),
    files: $('cycle-files'),
    period: $('cycle-period'),
    relief: $('cycle-relief'),
    seed: $('cycle-seed'),
    error: $('cycle-error'),
    workspace: $('cycle-workspace'),
    print: $('cycle-print'),
    printLayer: $('cycle-print-layer'),
    depth: $('cycle-depth'),
    depthLayer: $('cycle-depth-layer'),
    frameRange: $('cycle-frame-range'),
    frameLabel: $('cycle-frame-label'),
    frameTitle: $('cycle-frame-title'),
    prev: $('cycle-prev'),
    next: $('cycle-next'),
    download: $('cycle-download'),
    cycleTotal: $('cycle-total'),
    markerAdd: $('marker-add'),
    markerList: $('marker-list'),
    transitionSelect: $('transition-select'),
    transitionPrev: $('transition-prev'),
    transitionNext: $('transition-next'),
    transitionSummary: $('transition-summary'),
    comparisonList: $('comparison-list'),
    sampleOccluder: $('cycle-sample-occluder'),
    sampleTransparent: $('cycle-sample-transparent'),
  };
}

export function initCyclePanel() {
  const els = collectElements();
  const state = {
    frames: null,
    markers: [],
    result: null,
    frameIndex: 0,
    activeMarker: 0,
    transitionIndex: 0,
    loadTicket: 0,
  };

  const notify = message => { els.error.textContent = message || ''; };

  function readOptions() {
    return {
      period: els.period.valueAsNumber,
      relief: els.relief.valueAsNumber / 100,
      seed: els.seed.valueAsNumber,
    };
  }

  function syncMainParams() {
    // 循环参数与上方单图表单保持同一组参考间距/幅度/种子。
    const form = mainElements.form;
    form.elements.period.value = els.period.value;
    form.elements.relief.value = els.relief.value;
    form.elements.seed.value = els.seed.value;
  }

  function applyPeriodLimit(width) {
    els.period.max = String(Math.min(240, width - 1));
    if (Number.isFinite(els.period.valueAsNumber) && els.period.valueAsNumber > Number(els.period.max)) {
      els.period.value = els.period.max;
    }
    limitPeriod(mainElements.form, width);
  }

  function solve() {
    if (!state.frames) return;
    try {
      state.result = solveCycle(state.frames, readOptions(), state.markers);
      state.frameIndex = Math.min(state.frameIndex, state.result.frameCount - 1);
      state.transitionIndex = Math.min(state.transitionIndex, state.result.transitions.length - 1);
      els.workspace.hidden = false;
      notify('');
      renderCycleView(els, state);
    } catch (error) {
      state.result = null;
      notify(error.message);
      els.workspace.hidden = true;
    }
  }

  function loadDecoded(frames, markers) {
    state.frames = frames;
    state.markers = markers;
    state.frameIndex = 0;
    state.activeMarker = 0;
    state.transitionIndex = 0;
    applyPeriodLimit(frames[0].width);
    solve();
  }

  async function loadImageFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length < 2 || files.length > 16) {
      notify('循环制版需要选择 2 至 16 张深度图');
      return;
    }
    const ticket = ++state.loadTicket;
    try {
      const decoded = [];
      for (const file of files) {
        const bitmap = await createImageBitmap(file);
        try {
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext('2d');
          context.drawImage(bitmap, 0, 0);
          const imageData = context.getImageData(0, 0, bitmap.width, bitmap.height);
          decoded.push(decodeCycleFrame(bitmap.width, bitmap.height, imageData.data));
        } finally {
          bitmap.close();
        }
      }
      if (ticket !== state.loadTicket) return;
      const width = decoded[0].width;
      const height = decoded[0].height;
      if (decoded.some(frame => frame.width !== width || frame.height !== height)) {
        throw new Error('各帧深度图必须尺寸相同');
      }
      loadDecoded(decoded, []);
    } catch (error) {
      if (ticket === state.loadTicket) notify(error.message);
    }
  }

  function loadSample(variant) {
    const rawFrames = acceptanceRgbaFrames(variant);
    const frames = rawFrames.map(item => decodeCycleFrame(item.width, item.height, item.rgba));
    const markers = acceptanceMarkers().map(marker => ({
      label: marker.label,
      tracks: marker.tracks.map(coord => ({ ...coord })),
    }));
    els.period.value = String(acceptanceOptions.period);
    els.relief.value = String(acceptanceOptions.relief * 100);
    els.seed.value = String(acceptanceOptions.seed);
    syncMainParams();
    loadDecoded(frames, markers);
  }

  function showFrame(index) {
    if (!state.result) return;
    const count = state.result.frameCount;
    state.frameIndex = ((index % count) + count) % count;
    renderFrameOnly(els, state);
  }

  function showTransition(index) {
    if (!state.result) return;
    const count = state.result.transitions.length;
    state.transitionIndex = ((index % count) + count) % count;
    renderTransitionOnly(els, state);
  }

  // ---- 事件绑定 ----
  els.files.addEventListener('change', () => {
    // 先把 File 对象快照成数组，再清空 input；重置 value 会让活的 FileList 变空。
    const selected = Array.from(els.files.files || []);
    els.files.value = '';
    loadImageFiles(selected);
  });

  els.form.addEventListener('submit', event => {
    event.preventDefault();
    syncMainParams();
    const selected = Array.from(els.files.files || []);
    if (selected.length) {
      loadImageFiles(selected);
    } else {
      solve();
    }
  });

  for (const input of [els.period, els.relief, els.seed]) {
    input.addEventListener('input', () => {
      syncMainParams();
      solve();
    });
  }
  // 上方单图表单的参数改动同样镜像到循环参数（同一组参数）。
  for (const name of ['period', 'relief', 'seed']) {
    mainElements.form.elements[name].addEventListener('input', () => {
      els[name === 'relief' ? 'relief' : name].value = mainElements.form.elements[name].value;
      solve();
    });
  }

  els.sampleOccluder.addEventListener('click', () => loadSample('occluder'));
  els.sampleTransparent.addEventListener('click', () => loadSample('transparent'));

  els.prev.addEventListener('click', () => showFrame(state.frameIndex - 1));
  els.next.addEventListener('click', () => showFrame(state.frameIndex + 1));
  els.frameRange.addEventListener('input', () => showFrame(Number(els.frameRange.value)));

  els.transitionSelect.addEventListener('change', () => showTransition(Number(els.transitionSelect.value)));
  els.transitionPrev.addEventListener('click', () => showTransition(state.transitionIndex - 1));
  els.transitionNext.addEventListener('click', () => showTransition(state.transitionIndex + 1));

  els.download.addEventListener('click', () => {
    if (!state.result) {
      notify('请先载入循环深度图并制版');
      return;
    }
    downloadCycleFramePng(state.result.frames[state.frameIndex], state.frameIndex, notify);
  });

  els.markerAdd.addEventListener('click', () => {
    if (!state.frames) {
      notify('请先载入循环深度图');
      return;
    }
    if (state.markers.length >= 8) {
      notify('最多可给 8 处表面点编号');
      return;
    }
    state.markers.push({ label: '', tracks: state.frames.map(() => null) });
    state.activeMarker = state.markers.length - 1;
    solve();
  });

  // 标记列表的事件委托：选择编号 / 清本帧 / 删除。
  els.markerList.addEventListener('click', event => {
    const select = event.target.closest('[data-marker-select]');
    const clear = event.target.closest('[data-marker-clear-frame]');
    const remove = event.target.closest('[data-marker-remove]');
    if (select) {
      state.activeMarker = Number(select.dataset.markerSelect);
      renderCycleView(els, state);
      return;
    }
    if (clear) {
      const index = Number(clear.dataset.markerClearFrame);
      state.markers[index].tracks[state.frameIndex] = null;
      solve();
      return;
    }
    if (remove) {
      const index = Number(remove.dataset.markerRemove);
      state.markers.splice(index, 1);
      state.activeMarker = Math.min(state.activeMarker, Math.max(0, state.markers.length - 1));
      solve();
    }
  });

  // 点击深度图：把当前选中编号标到当前帧源像素。
  els.depth.addEventListener('click', event => {
    if (!state.frames || !state.result) return;
    if (state.markers.length === 0) {
      notify('请先添加一个编号，再点击深度图标注表面点');
      return;
    }
    const { row, center } = positionAt(event, els.depth);
    const frameIndex = state.frameIndex;
    const frame = state.frames[frameIndex];
    if (!frame.present[row * frame.width + center]) {
      notify(`第 ${frameIndex + 1} 帧 (${center}, ${row}) 是全透明缺测表面，不能标注；该帧可留空`);
      return;
    }
    const occupant = state.markers.findIndex((marker, index) => index !== state.activeMarker
      && marker.tracks[frameIndex]
      && marker.tracks[frameIndex].x === center
      && marker.tracks[frameIndex].y === row);
    if (occupant >= 0) {
      notify(`第 ${frameIndex + 1} 帧坐标 (${center}, ${row}) 已标注给编号 ${occupant + 1}，同一源像素只能标一个编号`);
      return;
    }
    state.markers[state.activeMarker].tracks[frameIndex] = { x: center, y: row };
    solve();
  });

  // 核对列表中的“查看帧”跳转。
  els.comparisonList.addEventListener('click', event => {
    const jump = event.target.closest('[data-jump-frame]');
    if (jump) showFrame(Number(jump.dataset.jumpFrame));
  });
}
