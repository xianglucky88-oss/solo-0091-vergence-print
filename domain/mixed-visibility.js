import { DIRECTIONS, mixedProject } from './mixed-plate.js';

function buildOwners(map, geometry, direction) {
  const { width, height, data } = map;
  const owners = new Int32Array(width * height).fill(-1);
  const put = (point, owner, depth) => {
    if (point.x < 0 || point.x >= width || point.y < 0 || point.y >= height) return;
    const index = point.y * width + point.x;
    const current = owners[index];
    if (current < 0 || depth > data[current]) owners[index] = owner;
  };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const center = y * width + x;
      const depth = data[center];
      const projection = mixedProject(x, y, depth, geometry, direction);
      put(projection.left, center, depth);
      put(projection.right, center, depth);
    }
  }
  return owners;
}

export function mixedVisibility(map, geometry, markers) {
  const { width, height, data } = map;
  const owners = {
    [DIRECTIONS.horizontal]: buildOwners(map, geometry, DIRECTIONS.horizontal),
    [DIRECTIONS.diagonal]: buildOwners(map, geometry, DIRECTIONS.diagonal),
  };

  return markers.map((marker, order) => {
    const center = marker.y * width + marker.x;
    const depth = data[center];
    const projection = mixedProject(marker.x, marker.y, depth, geometry, marker.direction);
    const outside = [projection.left, projection.right].some(point => point.x < 0 || point.x >= width || point.y < 0 || point.y >= height);
    const owner = owners[marker.direction];
    const leftIndex = outside ? -1 : projection.left.y * width + projection.left.x;
    const rightIndex = outside ? -1 : projection.right.y * width + projection.right.x;
    const hiddenLeft = !outside && data[owner[leftIndex]] > depth;
    const hiddenRight = !outside && data[owner[rightIndex]] > depth;
    return {
      ...marker,
      order,
      center,
      depth,
      ...projection,
      leftIndex: outside ? null : leftIndex,
      rightIndex: outside ? null : rightIndex,
      hiddenLeft,
      hiddenRight,
      state: outside ? 'outside' : hiddenLeft || hiddenRight ? 'occluded' : 'visible',
    };
  });
}
