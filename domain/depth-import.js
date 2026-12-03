import { depthMap } from './depth.js';
export function fromRgba(width, height, pixels) {
  if (pixels.length !== width * height * 4) throw new Error('深度图数据尺寸不匹配');
  return depthMap(width, height, (x, y) => {
    const i = (y * width + x) * 4;
    if (pixels[i + 3] !== 255) throw new Error('请使用不透明的深度图');
    return (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
  });
}
