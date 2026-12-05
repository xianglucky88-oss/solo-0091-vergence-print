// 精细制版的选项解析与校验。
// 视差标尺仍取自项目几何参数，但精细行使用舍入前的连续视差。
const HEX_COLOR = /^#?([0-9a-fA-F]{6})$/;

export function parseFineRows(input, height) {
  const tokens = Array.isArray(input) ? input.map(value => String(value)) : String(input ?? '').split(',');
  const rows = new Set();
  for (const token of tokens) {
    const text = token.trim();
    if (!text) continue;
    const match = /^(\d+)(?:-(\d+))?$/.exec(text);
    if (!match) throw new Error('精细制版行须写成如 3、5-8 的整数或区间');
    const start = Number(match[1]);
    const end = match[2] === undefined ? start : Number(match[2]);
    if (end < start) throw new Error('精细制版行区间起点不能大于终点');
    for (let row = start; row <= end; row += 1) {
      if (!Number.isInteger(row) || row < 0 || row >= height) throw new Error('精细制版行超出图像高度范围');
      rows.add(row);
    }
  }
  return [...rows].sort((a, b) => a - b);
}

export function parseInkList(input, label) {
  const inks = [];
  for (const token of String(input ?? '').split(',')) {
    const text = token.trim();
    if (!text) continue;
    const match = HEX_COLOR.exec(text);
    if (!match) throw new Error(`${label}印色须为 #RRGGBB 十六进制色值`);
    const value = Number.parseInt(match[1], 16);
    inks.push([(value >> 16) & 255, (value >> 8) & 255, value & 255]);
  }
  return inks;
}

function validateInks(inks, label) {
  if (!Array.isArray(inks) || inks.length === 0) throw new Error(`${label}印色至少需要一种可用印色`);
  for (const color of inks) {
    if (!Array.isArray(color) || color.length !== 3 || color.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) {
      throw new Error(`${label}印色的红绿蓝读数须为 0–255 的整数`);
    }
  }
}

// 未显式给色时，按亮度把色板一分为二：暗色归背景、亮色归前景，组内保持色板顺序。
export function deriveInks(paletteColors) {
  const ranked = paletteColors
    .map((color, index) => ({ index, luminance: 0.2126 * color[0] + 0.7152 * color[1] + 0.0722 * color[2] }))
    .sort((a, b) => a.luminance - b.luminance || a.index - b.index);
  const split = Math.floor(ranked.length / 2);
  const background = ranked.slice(0, split).map(item => paletteColors[item.index]);
  const foreground = ranked.slice(split).map(item => paletteColors[item.index]);
  return { foreground, background };
}

export function colorDistance2(a, b) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

export function resolveFine(options, height, paletteColors) {
  const rows = parseFineRows(options.fineRows, height);
  const depthSplit = Number(options.depthSplit);
  if (!Number.isFinite(depthSplit) || depthSplit < 0 || depthSplit > 1) throw new Error('深浅分界须介于 0 与 1');
  const minColorDistance = Number(options.minColorDistance);
  if (!Number.isFinite(minColorDistance) || minColorDistance < 0) throw new Error('最小色距不能为负');
  const derived = deriveInks(paletteColors);
  const foregroundInks = options.foregroundInks && String(options.foregroundInks).trim()
    ? parseInkList(options.foregroundInks, '前景') : derived.foreground;
  const backgroundInks = options.backgroundInks && String(options.backgroundInks).trim()
    ? parseInkList(options.backgroundInks, '背景') : derived.background;
  validateInks(foregroundInks, '前景');
  validateInks(backgroundInks, '背景');
  const minDistance2 = minColorDistance ** 2;
  const feasible = foregroundInks.some(foreground => backgroundInks.some(background => colorDistance2(foreground, background) >= minDistance2));
  if (!feasible) throw new Error('最小色距超过两类印色可达到的最大色差，无法实际配色');
  return Object.freeze({
    rows,
    rowSet: new Set(rows),
    depthSplit,
    minColorDistance,
    minDistance2,
    foregroundInks: Object.freeze(foregroundInks.map(color => Object.freeze([...color]))),
    backgroundInks: Object.freeze(backgroundInks.map(color => Object.freeze([...color]))),
  });
}
