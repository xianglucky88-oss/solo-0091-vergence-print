// 整点量化：整点 k 占据 [k-0.5, k+0.5]，即中心到两侧各半点。
// 一个源条带最多印一对等色点；同一段源条带必须在两眼都可见且分别落入两个整点，
// 才贡献这对点的覆盖量（双眼可见源段的交集长度）。
import { EPS, unionIntervals } from './fine-visibility.js';

function intersectLength(aIntervals, bIntervals) {
  let total = 0;
  for (const [aStart, aEnd] of aIntervals) {
    for (const [bStart, bEnd] of bIntervals) {
      const from = Math.max(aStart, bStart);
      const to = Math.min(aEnd, bEnd);
      if (to - from > EPS) total += to - from;
    }
  }
  return total;
}

// 眼轴可见片段决定实际压到哪些整点；同时给出该整点对应的源坐标范围。
// 左眼源坐标 u = e + half；右眼源坐标 u = e - half。
function eyeDots(eyeIntervals, half, eye, width) {
  const dots = [];
  for (const [start, end] of unionIntervals(eyeIntervals)) {
    // 整点 k 占 [k-0.5, k+0.5]，与可见片段 [start,end] 有正宽重叠才枚举；
    // 仅在端点相切（重叠宽为 0）时不计。
    const first = Math.floor(start + 0.5);
    const last = Math.ceil(end - 0.5);
    for (let dot = first; dot <= last; dot += 1) {
      const overlap = Math.min(end, dot + 0.5) - Math.max(start, dot - 0.5);
      if (overlap <= EPS) continue;
      if (dot < 0 || dot >= width || dots.some(item => item.dot === dot)) continue;
      // 整点 k 的源条带范围宽一印点：源中心各向两侧半点。
      const sourceStart = eye === 'left' ? dot + half - 0.5 : dot - half - 0.5;
      const sourceEnd = eye === 'left' ? dot + half + 0.5 : dot - half + 0.5;
      dots.push({ dot, sourceStart, sourceEnd });
    }
  }
  return dots;
}

function clipToSources(intervals, sourceStart, sourceEnd) {
  return intervals
    .map(([start, end]) => [Math.max(start, sourceStart), Math.min(end, sourceEnd)])
    .filter(([start, end]) => end - start > EPS);
}

export function fineCandidates(visibility) {
  return visibility.map(strip => {
    const half = strip.separation / 2;
    const width = visibility.length;
    const leftDots = eyeDots(strip.leftEyeIntervals, half, 'left', width);
    const rightDots = eyeDots(strip.rightEyeIntervals, half, 'right', width);
    const candidates = [];
    for (const left of leftDots) {
      for (const right of rightDots) {
        // 双眼各自实际可见的源片段，再与整点对应的源条带范围求交。
        const leftVisible = clipToSources(strip.leftIntervals, left.sourceStart, left.sourceEnd);
        const rightVisible = clipToSources(strip.rightIntervals, right.sourceStart, right.sourceEnd);
        const coverage = intersectLength(leftVisible, rightVisible);
        if (coverage <= EPS) continue;
        candidates.push({ left: left.dot, right: right.dot, coverage });
      }
    }
    candidates.sort((a, b) => b.coverage - a.coverage || a.left - b.left || a.right - b.right);
    const best = candidates[0] ?? null;
    const state = !strip.inViewLeft || !strip.inViewRight
      ? 'outside'
      : best
        ? 'visible'
        : 'occluded';
    return {
      center: strip.center,
      depth: strip.depth,
      separation: strip.separation,
      eyeCenterLeft: strip.eyeCenterLeft,
      eyeCenterRight: strip.eyeCenterRight,
      left: best ? best.left : Math.round(strip.eyeCenterLeft),
      right: best ? best.right : Math.round(strip.eyeCenterRight),
      candidates,
      state,
      retained: false,
      coverage: best ? best.coverage : 0,
    };
  });
}
