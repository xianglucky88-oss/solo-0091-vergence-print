import { planLamp } from '../domain/lamp.js';
import { inspectLampPoint, formatLampInspection } from '../domain/lamp-inspect.js';
import { draw } from './canvas-view.js';
import { exportLampPlate } from './lamp-export.js';
import { positionAt } from './position.js';

const PIECE_COLORS = ['#90ccab', '#eab471', '#8fb8e8', '#d8a0e0', '#e8d871', '#7fd4d4', '#f09a8f', '#b7e08a'];

export function parseNumberList(text) {
  return String(text ?? '').split(/[,，;；\s]+/).filter(Boolean).map(Number);
}

/** 支持 “列:权重” 与 “行:列:权重” 两种写法，多个条目用逗号或空白分隔。 */
export function parseProtection(text) {
  return String(text ?? '').split(/[,，;；]+/).map(token => token.trim()).filter(Boolean).map(token => {
    const parts = token.split(/[:：]/).map(part => Number(part.trim()));
    if (parts.length === 2) return { x: parts[0], weight: parts[1] };
    if (parts.length === 3) return { row: parts[0], x: parts[1], weight: parts[2] };
    throw new RangeError(`保护源点写法无效：${token}（应为 列:权重）`);
  });
}

function cyclicRangeText(columns) {
  if (columns.length === 0) return '（空片）';
  const first = columns[0];
  const last = columns[columns.length - 1];
  const contiguous = columns.every((value, index) => index === 0 || value === columns[index - 1] + 1);
  if (contiguous && first <= last) return `原列 ${first}–${last}`;
  return `原列 ${first} 起顺行 ${columns.length} 列，绕接至 ${last}`;
}

function pngRangeText(plate, columns) {
  const pngColumns = columns.map(column => plate.mapping.originalPng[column]);
  return `PNG 列 ${Math.min(...pngColumns)}–${Math.max(...pngColumns)}`;
}

function pngRuns(plate) {
  const runs = [];
  let start = 0;
  while (start < plate.width) {
    const originalStart = plate.mapping.pngOriginal[start];
    const seamStart = plate.layout.seamColumns.has(originalStart);
    const pieceStart = plate.layout.pieceMap[originalStart];
    let end = start;
    while (end + 1 < plate.width) {
      const nextOriginal = plate.mapping.pngOriginal[end + 1];
      const nextSeam = plate.layout.seamColumns.has(nextOriginal);
      const nextPiece = plate.layout.pieceMap[nextOriginal];
      if (nextSeam !== seamStart || (!seamStart && nextPiece !== pieceStart)) break;
      end += 1;
    }
    runs.push({
      seam: seamStart,
      pieceId: pieceStart < 0 ? null : pieceStart,
      pngStart: start,
      pngEnd: end,
      width: end - start + 1,
      originalStart: plate.mapping.pngOriginal[start],
    });
    start = end + 1;
  }
  return runs;
}

export function initLampPanel({ getMap, getOptions, loadAcceptanceFixture }) {
  const form = document.getElementById('lampForm');
  const candidatesInput = document.getElementById('lampCandidates');
  const seamWidthInput = document.getElementById('lampSeamWidth');
  const piecesInput = document.getElementById('lampPieces');
  const minInput = document.getElementById('lampMin');
  const maxInput = document.getElementById('lampMax');
  const protectionInput = document.getElementById('lampProtect');
  const acceptButton = document.getElementById('lampAccept');
  const downloadButton = document.getElementById('lampDownload');
  const errorElement = document.getElementById('lampError');
  const statusElement = document.getElementById('lampStatus');
  const printCanvas = document.getElementById('lampPrint');
  const segmentsElement = document.getElementById('lampSegments');
  const piecesElement = document.getElementById('lampPieces');
  const rowSlider = document.getElementById('lampRow');
  const columnSlider = document.getElementById('lampColumn');
  const probeElement = document.getElementById('lampProbe');

  let plate = null;
  const point = { row: 0, x: 1 };
  const notify = message => { errorElement.textContent = message; };

  function readOrder() {
    return {
      candidates: parseNumberList(candidatesInput.value),
      seamWidth: seamWidthInput.valueAsNumber,
      pieces: piecesInput.valueAsNumber,
      minWidth: minInput.valueAsNumber,
      maxWidth: maxInput.valueAsNumber,
      protection: parseProtection(protectionInput.value),
    };
  }

  function syncSliders() {
    rowSlider.max = Math.max(0, plate.height - 1);
    columnSlider.max = plate.width - 1;
    rowSlider.value = point.row;
    columnSlider.value = point.x;
  }

  function renderProbe() {
    if (!plate) return;
    const info = inspectLampPoint(plate, point.row, point.x);
    probeElement.textContent = formatLampInspection(info);
  }

  function renderSegments() {
    segmentsElement.replaceChildren();
    for (const run of pngRuns(plate)) {
      const segment = document.createElement('button');
      segment.type = 'button';
      segment.className = `seg seg-clickable ${run.seam ? 'seg-seam' : 'seg-piece'}`;
      segment.style.flexGrow = String(run.width);
      segment.style.flexBasis = '0';
      if (!run.seam) segment.style.background = PIECE_COLORS[run.pieceId % PIECE_COLORS.length];
      segment.textContent = run.seam
        ? `缝 ${run.width}px`
        : `片${run.pieceId + 1}·宽${run.width}`;
      segment.title = run.seam
        ? `白缝带：原图起列 ${run.originalStart}，宽 ${run.width}，PNG 列 ${run.pngStart}–${run.pngEnd}`
        : `片 ${run.pieceId + 1}：${cyclicRangeText(plate.layout.pieces[run.pieceId].columns)}，有效宽 ${run.width}；PNG 列 ${run.pngStart}–${run.pngEnd}`;
      segment.addEventListener('click', () => {
        point.x = run.originalStart;
        syncSliders();
        renderProbe();
      });
      segmentsElement.append(segment);
    }
  }

  function renderPieceList() {
    piecesElement.replaceChildren();
    for (const piece of plate.layout.pieces) {
      const item = document.createElement('li');
      const color = PIECE_COLORS[piece.id % PIECE_COLORS.length];
      const title = document.createElement('strong');
      title.textContent = `片 ${piece.id + 1} · 有效印宽 ${piece.width} 列`;
      title.style.color = color;
      const range = document.createElement('div');
      range.textContent = `${cyclicRangeText(piece.columns)}；${pngRangeText(plate, piece.columns)}`;
      const seams = document.createElement('div');
      seams.textContent = `边界缝带：起列 ${piece.afterSeamStart} 与 ${piece.nextSeamStart}（共同缝宽 ${plate.order.seamWidth}）`;
      const inspect = document.createElement('button');
      inspect.type = 'button';
      inspect.textContent = '点查本片首列';
      inspect.addEventListener('click', () => {
        point.x = piece.columns[0] ?? piece.afterSeamStart;
        syncSliders();
        renderProbe();
      });
      item.append(title, range, seams, inspect);
      piecesElement.append(item);
    }
    const seamSummary = plate.layout.bands.map(band =>
      `原列 ${band.start} → PNG 列 ${plate.mapping.originalPng[band.start]}（宽 ${band.width} 纯白）`).join('；');
    statusElement.textContent = `已选 ${plate.selected.length} 道缝：${seamSummary}。全图保住 ${plate.totals.pairs} 对，保护权重和 ${plate.totals.protectedWeight}。`;
  }

  function renderPlate(result) {
    plate = result.plate;
    draw(printCanvas, plate.pixels, plate.width, plate.height);
    point.row = Math.min(point.row, plate.height - 1);
    point.x = Math.min(point.x, plate.width - 1);
    syncSliders();
    renderSegments();
    renderPieceList();
    renderProbe();
  }

  function generate() {
    const result = planLamp(getMap(), readOrder(), getOptions());
    if (!result.ok) {
      notify(`${result.reason}；已保留上次成功印版。`);
      return;
    }
    notify('');
    renderPlate(result);
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      generate();
    } catch (error) {
      notify(error.message);
    }
  });

  acceptButton.addEventListener('click', () => {
    candidatesInput.value = '58,35,29,61,0';
    seamWidthInput.value = '1';
    piecesInput.value = '2';
    minInput.value = '27';
    maxInput.value = '35';
    protectionInput.value = '1:2,6:1';
    loadAcceptanceFixture();
    try {
      generate();
    } catch (error) {
      notify(error.message);
    }
  });

  downloadButton.addEventListener('click', () => {
    if (!plate) {
      notify('请先计算并生成灯罩版');
      return;
    }
    exportLampPlate(plate, notify);
  });

  printCanvas.addEventListener('click', event => {
    if (!plate) return;
    const position = positionAt(event, printCanvas);
    point.row = position.row;
    point.x = plate.mapping.pngOriginal[position.center];
    syncSliders();
    renderProbe();
  });

  rowSlider.addEventListener('input', () => {
    point.row = rowSlider.valueAsNumber;
    renderProbe();
  });
  columnSlider.addEventListener('input', () => {
    point.x = columnSlider.valueAsNumber;
    renderProbe();
  });

  return { generate, getPlate: () => plate };
}
