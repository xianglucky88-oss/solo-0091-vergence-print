import { draw } from './canvas-view.js';
import { cycleDepthPixels } from '../domain/cycle-import.js';

export const MARKER_COLORS = ['#ff7a7a', '#4dd0e1', '#ffd166', '#90ccab', '#c792ea', '#ff9f43', '#74b9ff', '#f8a5c2'];
const EYE_LABELS = { left: '左眼', right: '右眼' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function markerColor(number) {
  return MARKER_COLORS[(number - 1) % MARKER_COLORS.length];
}

// 把印点线性下标拆成画布内坐标（与 canvas backing 尺寸一致）。
function dotCell(dot, width) {
  return { x: dot % width, y: Math.floor(dot / width) };
}

function buildPrintLayer(els, state) {
  const { result, frameIndex, transitionIndex } = state;
  const transition = result.transitions[transitionIndex];
  const boxes = [];
  for (const record of transition.comparisons) {
    if (record.status !== 'counted') continue;
    const color = markerColor(record.marker);
    const endpoints = [
      { frame: record.fromFrame, dot: record.fromDot, side: 'from' },
      { frame: record.toFrame, dot: record.toDot, side: 'to' },
    ];
    for (const endpoint of endpoints) {
      if (endpoint.frame !== frameIndex) continue;
      const { x, y } = dotCell(endpoint.dot, result.width);
      const classes = ['dot-mark', record.changed ? 'dot-mark-changed' : 'dot-mark-same'];
      boxes.push(
        `<div class="${classes.join(' ')}" title="编号 ${record.marker}${record.label ? `（${escapeHtml(record.label)}）` : ''} · ${EYE_LABELS[record.eye]} · ${record.changed ? '变化' : '一致'}" `
        + `style="left:${(x / result.width) * 100}%;top:${(y / result.height) * 100}%;width:${100 / result.width}%;height:${100 / result.height}%;--mark-color:${color}"></div>`,
      );
    }
  }
  els.printLayer.innerHTML = boxes.join('');
}

function buildDepthLayer(els, state) {
  const { markers, frameIndex } = state;
  const { width, height } = state.result;
  const pins = markers.map((marker, index) => {
    const coord = marker.tracks[frameIndex];
    if (!coord) return '';
    const color = MARKER_COLORS[index % MARKER_COLORS.length];
    const label = marker.label ? ` ${escapeHtml(marker.label)}` : '';
    return `<div class="marker-pin" title="编号 ${index + 1}${label} · 源像素 (${coord.x}, ${coord.y})" `
      + `style="left:${((coord.x + 0.5) / width) * 100}%;top:${((coord.y + 0.5) / height) * 100}%;--marker-color:${color}">${index + 1}</div>`;
  }).join('');
  els.depthLayer.innerHTML = pins;
}

function renderFrameBar(els, state) {
  const { result, frameIndex } = state;
  const count = result.frameCount;
  els.frameRange.max = String(count - 1);
  els.frameRange.value = String(frameIndex);
  els.frameLabel.textContent = `第 ${frameIndex + 1} / ${count} 帧`;
  els.frameTitle.textContent = String(frameIndex + 1);
}

function renderTotals(els, state) {
  const { result } = state;
  els.cycleTotal.textContent = `整圈最少变化 ${result.totalChanges} 次 · 相对各帧参考稿改动印点总数 ${result.totalChangedDots} · 两级灰 ${result.grays.dark}/${result.grays.light}`;
}

function renderMarkerList(els, state) {
  const { markers, activeMarker, frameIndex } = state;
  els.markerAdd.disabled = markers.length >= 8;
  if (markers.length === 0) {
    els.markerList.innerHTML = '<p class="cycle-hint">还没有编号。点击“＋ 添加编号”（最多 8 处），再在当前帧深度图上点击该表面点所在的源像素。</p>';
    return;
  }
  els.markerList.innerHTML = markers.map((marker, index) => {
    const coords = marker.tracks.map((coord, f) => (coord ? `帧${f + 1}(${coord.x},${coord.y})` : `帧${f + 1}·空`)).join('　');
    const active = index === activeMarker ? ' marker-row-active' : '';
    const color = MARKER_COLORS[index % MARKER_COLORS.length];
    return `<div class="marker-row${active}" style="--marker-color:${color}">
      <button type="button" class="marker-chip" data-marker-select="${index}" aria-pressed="${index === activeMarker}">
        <span class="marker-badge">${index + 1}</span><span class="marker-name">${marker.label ? escapeHtml(marker.label) : `编号 ${index + 1}`}</span>
      </button>
      <span class="marker-coords">${coords}</span>
      <span class="marker-row-actions">
        <button type="button" class="mini-btn" data-marker-clear-frame="${index}" title="把该编号在当前帧的标注留空">清本帧</button>
        <button type="button" class="mini-btn mini-btn-danger" data-marker-remove="${index}" title="删除该编号">删除</button>
      </span>
    </div>`;
  }).join('');
  // 当前帧提示由控制器在点击时使用；这里仅保持选中态可见。
  void frameIndex;
}

function renderTransitionSelect(els, state) {
  const { result, transitionIndex } = state;
  const options = result.transitions.map((transition, index) => {
    const { fromFrame, toFrame } = transition;
    const suffix = toFrame === 0 ? '（末帧切回首帧）' : '';
    return `<option value="${index}">切换 ${fromFrame + 1} → ${toFrame + 1}${suffix} · ${transition.changes} 次变化</option>`;
  }).join('');
  els.transitionSelect.innerHTML = options;
  els.transitionSelect.value = String(transitionIndex);
  const transition = result.transitions[transitionIndex];
  els.transitionSummary.textContent = `本切换共 ${transition.changes} 个编号-眼睛印点变色；只有同编号、同一只眼在两帧都实际看到该表面点时才比较。`;
}

function renderComparisonList(els, state) {
  const { result, transitionIndex } = state;
  const transition = result.transitions[transitionIndex];
  els.comparisonList.innerHTML = transition.comparisons.map((record) => {
    const color = markerColor(record.marker);
    const idText = `编号 ${record.marker}${record.label ? `（${escapeHtml(record.label)}）` : ''} · ${EYE_LABELS[record.eye]}`;
    if (record.status !== 'counted') {
      return `<li class="cmp-row cmp-skip">
        <span class="cmp-id"><i class="cmp-dot" style="background:${color}"></i>${idText}</span>
        <span class="cmp-skip-text">跳过核对：${escapeHtml(record.reason)}</span>
      </li>`;
    }
    const verdictClass = record.changed ? 'cmp-changed' : 'cmp-same';
    return `<li class="cmp-row ${verdictClass}">
      <span class="cmp-id"><i class="cmp-dot" style="background:${color}"></i>${idText}</span>
      <span class="cmp-values"><b>${record.fromColor}</b><span class="cmp-arrow">→</span><b>${record.toColor}</b></span>
      <span class="cmp-verdict">${record.changed ? '颜色不同 · 计 1 次变化' : '颜色一致'}</span>
      <span class="cmp-jumps">
        <button type="button" class="mini-btn" data-jump-frame="${record.fromFrame}">查看帧 ${record.fromFrame + 1}</button>
        <button type="button" class="mini-btn" data-jump-frame="${record.toFrame}">查看帧 ${record.toFrame + 1}</button>
      </span>
    </li>`;
  }).join('');
}

// 完整重绘（求解、切帧、切换、标注变化后调用）。
export function renderCycleView(els, state) {
  if (!state.result) return;
  const frame = state.result.frames[state.frameIndex];
  draw(els.print, frame.pixels, state.result.width, state.result.height);
  draw(els.depth, cycleDepthPixels(state.frames[state.frameIndex]), state.result.width, state.result.height);
  renderFrameBar(els, state);
  renderTotals(els, state);
  renderMarkerList(els, state);
  renderTransitionSelect(els, state);
  renderComparisonList(els, state);
  buildPrintLayer(els, state);
  buildDepthLayer(els, state);
}

// 仅切帧时的轻量重绘（画布与覆盖层、帧条）。
export function renderFrameOnly(els, state) {
  if (!state.result) return;
  const frame = state.result.frames[state.frameIndex];
  draw(els.print, frame.pixels, state.result.width, state.result.height);
  draw(els.depth, cycleDepthPixels(state.frames[state.frameIndex]), state.result.width, state.result.height);
  renderFrameBar(els, state);
  buildPrintLayer(els, state);
  buildDepthLayer(els, state);
}

// 仅切换核对项时重绘列表与印点高亮。
export function renderTransitionOnly(els, state) {
  if (!state.result) return;
  renderTransitionSelect(els, state);
  renderComparisonList(els, state);
  buildPrintLayer(els, state);
}
