import { disparity } from './disparity.js';
import { project } from './projection.js';

/**
 * 闭合灯罩的整圈坐标：深度图每行最右列与最左列相接，列号按周长取模。
 * 起列可以是原图列号，缝带按列号递增延伸，越过原图右边后从第零列继续。
 */
export function wrapColumn(column, width) {
  return ((column % width) + width) % width;
}

/**
 * 沿用平面入口的 project()：整数视差由 disparity() 给出，奇数间距时
 * 左眼分得 floor(sep/2)、右眼分得 ceil(sep/2)（奇数间距分配不变）。
 * 这里只把两个印点位置折回整圈坐标。
 */
export function cylinderProject(center, separation, width) {
  const flat = project(center, separation);
  return {
    rawLeft: flat.left,
    rawRight: flat.right,
    left: wrapColumn(flat.left, width),
    right: wrapColumn(flat.right, width),
  };
}

/**
 * 一只眼在整圈各列上的最近来源。候选按原图横坐标升序遍历，
 * 同眼同位只认深度最大（最近）的来源；等深时严格大于才替换，
 * 因此保留先遍历到的、原图横坐标较小的来源。
 * 即使某来源最终不出对，它仍参与归属并遮挡后面的表面。
 */
export function cylinderOwners(width, candidates, eye) {
  const owners = new Int32Array(width).fill(-1);
  for (const candidate of candidates) {
    const position = candidate[eye];
    const previous = owners[position];
    if (previous < 0 || candidate.depth > candidates[previous].depth) {
      owners[position] = candidate.center;
    }
  }
  return owners;
}

/**
 * 对一行深度做整圈双眼扫描，返回每个原图源点的投影、归属与遮挡证据。
 * 记录坐标一律使用原图（整圈）列号。
 */
export function scanCylinderRow(depths, geometry) {
  const width = depths.length;
  const candidates = Array.from(depths, (depth, center) => {
    const separation = disparity(depth, geometry);
    const projected = cylinderProject(center, separation, width);
    return { center, depth, separation, ...projected };
  });
  const leftOwners = cylinderOwners(width, candidates, 'left');
  const rightOwners = cylinderOwners(width, candidates, 'right');
  return candidates.map(candidate => {
    const ownerLeft = leftOwners[candidate.left];
    const ownerRight = rightOwners[candidate.right];
    return {
      ...candidate,
      ownerLeft,
      ownerRight,
      visible: ownerLeft === candidate.center && ownerRight === candidate.center,
      blockedByLeft: ownerLeft === candidate.center ? null : ownerLeft,
      blockedByRight: ownerRight === candidate.center ? null : ownerRight,
    };
  });
}
