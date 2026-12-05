// 精细制版的连续几何：每个深度像素是宽一印点的源条带，
// 舍入前的视差决定其左右眼位置，两眼相对源中心各偏一半视差。
// 近条带在每只眼只遮住实际压到的部分；等深条带视为同一层，互不遮挡；图外不算可见。
export const EPS = 1e-9;

export function rawDisparity(depth, optics) {
  return optics.period * (1 - depth * optics.relief);
}

export function clipIntervals(intervals, low, high) {
  const clipped = [];
  for (const [start, end] of intervals) {
    if (end <= low + EPS || start >= high - EPS) continue;
    clipped.push([Math.max(start, low), Math.min(end, high)]);
  }
  return clipped;
}

export function subtractIntervals(visible, blockers) {
  let remaining = visible.map(interval => [...interval]);
  for (const [blockStart, blockEnd] of blockers) {
    const next = [];
    for (const [start, end] of remaining) {
      if (blockEnd <= start + EPS || blockStart >= end - EPS) {
        next.push([start, end]);
      } else {
        if (blockStart > start + EPS) next.push([start, blockStart]);
        if (blockEnd < end - EPS) next.push([blockEnd, end]);
      }
    }
    remaining = next;
    if (remaining.length === 0) break;
  }
  return remaining;
}

// 把互相接触或重叠的片段并成有序、不相交区间。
export function unionIntervals(intervals) {
  const sorted = intervals.filter(([start, end]) => end - start > EPS).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1] + EPS) last[1] = Math.max(last[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged;
}

// 按深度从近到远分层；只有更靠近的层才成为遮挡物，等深条带同层互不遮挡。
function visibleForEye(strips, eye, width) {
  const layers = new Map();
  strips.forEach((strip, index) => {
    const key = strip.depth;
    if (!layers.has(key)) layers.set(key, []);
    layers.get(key).push(index);
  });
  const orderedDepths = [...layers.keys()].sort((a, b) => b - a);
  const result = Array.from({ length: strips.length }, () => []);
  const blockers = [];
  for (const depth of orderedDepths) {
    const layerBlockers = [];
    for (const index of layers.get(depth)) {
      const own = clipIntervals([strips[index][eye]], 0, width);
      const visible = subtractIntervals(own, blockers);
      result[index] = visible;
      layerBlockers.push(...visible);
    }
    // 本层对更远层整体成为遮挡面；同层之间已天然互不计入。
    blockers.push(...unionIntervals(layerBlockers));
  }
  return result;
}

// 入参为一行的归一化深度（亮处为近，数值越大越近）。
export function fineVisibility(depths, optics) {
  const width = depths.length;
  const strips = Array.from(depths, (depth, center) => {
    const separation = rawDisparity(depth, optics);
    const half = separation / 2;
    return {
      center,
      depth,
      separation,
      left: [center - half - 0.5, center - half + 0.5],
      right: [center + half - 0.5, center + half + 0.5],
    };
  });
  const leftEye = visibleForEye(strips, 'left', width);
  const rightEye = visibleForEye(strips, 'right', width);
  return strips.map((strip, index) => {
    // 眼坐标片段换回源坐标，便于在统一的源条带坐标系里量化整点覆盖。
    const leftIntervals = unionIntervals(leftEye[index].map(([start, end]) => [start + strip.separation / 2 + 0.5, end + strip.separation / 2 + 0.5]));
    const rightIntervals = unionIntervals(rightEye[index].map(([start, end]) => [start - strip.separation / 2 + 0.5, end - strip.separation / 2 + 0.5]));
    return {
      center: strip.center,
      depth: strip.depth,
      separation: strip.separation,
      eyeCenterLeft: strip.left[0] + 0.5,
      eyeCenterRight: strip.right[0] + 0.5,
      leftEyeIntervals: leftEye[index],
      rightEyeIntervals: rightEye[index],
      leftIntervals,
      rightIntervals,
      inViewLeft: clipIntervals([strip.left], 0, width).length > 0,
      inViewRight: clipIntervals([strip.right], 0, width).length > 0,
    };
  });
}
