import { validateSize } from './dimensions.js';

// 循环制版的三态透明度解码：
//   alpha === 255 -> 按原单图入口的亮度公式换算归一化深度（亮处为近）
//   alpha === 0   -> 全透明 = 没有测到的表面：不投影、不遮挡（depth 为 NaN）
//   其他 alpha    -> 输入无效
// RGB 在全透明像素上被忽略（例如白底全透明像素仍属缺测）。
export function decodeCycleFrame(width, height, rgba) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError('深度图尺寸无效');
  }
  validateSize(width, height);
  if (!(rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array) || rgba.length !== width * height * 4) {
    throw new Error('深度图数据尺寸不匹配');
  }
  const depth = new Float32Array(width * height);
  const present = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) {
    const i = p * 4;
    const alpha = rgba[i + 3];
    if (alpha === 255) {
      depth[p] = (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
      present[p] = 1;
    } else if (alpha === 0) {
      depth[p] = Number.NaN;
      present[p] = 0;
    } else {
      throw new Error('深度图含半透明像素：循环制版只接受全不透明或全透明像素，输入无效');
    }
  }
  return { width, height, depth, present };
}

// 输入为 [{ width, height, rgba }, ...]（2–16 张，同尺寸）。
export function decodeCycleSequence(inputs) {
  if (!Array.isArray(inputs) || inputs.length < 2 || inputs.length > 16) {
    throw new Error('循环制版需要 2 至 16 张深度图');
  }
  const width = inputs[0].width;
  const height = inputs[0].height;
  for (const item of inputs) {
    if (!item || item.width !== width || item.height !== height) {
      throw new Error('各帧深度图必须尺寸相同');
    }
  }
  return inputs.map(item => decodeCycleFrame(item.width, item.height, item.rgba));
}

// 供预览使用：不透明像素显示深度灰阶，缺测像素显示深色棋盘，便于核对透明度。
export function cycleDepthPixels(frame) {
  const { width, height, depth, present } = frame;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = y * width + x;
      const i = p * 4;
      if (present[p]) {
        const shade = Math.round(255 * depth[p]);
        pixels.set([shade, shade, shade, 255], i);
      } else {
        const checker = (x + y) % 2 === 0;
        pixels.set(checker ? [26, 35, 44, 255] : [42, 54, 66, 255], i);
      }
    }
  }
  return pixels;
}
