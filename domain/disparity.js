export function disparity(depth, geometry) {
  return Math.round(geometry.period * (1 - depth * geometry.relief));
}
