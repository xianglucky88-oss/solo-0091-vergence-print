import { validateSize } from './dimensions.js';
export function depthMap(width, height, sample) {
  validateSize(width, height);
  return { width, height, data: Float32Array.from({ length: width * height }, (_, i) => sample(i % width, Math.floor(i / width))) };
}
