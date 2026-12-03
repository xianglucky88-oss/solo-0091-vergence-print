import { depthMap } from './depth.js';
export function sampleDepth() {
  return depthMap(640, 320, (x, y) => {
    const radius = Math.hypot((x - 320) / 105, (y - 160) / 105);
    if (radius < 0.34) return 0.25;
    if (radius < 0.88) return 0.94 - radius * 0.36;
    if (Math.abs(y - (72 + x * 0.24)) < 18) return 0.43;
    return 0.08;
  });
}
