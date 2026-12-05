// 精细制版的选择与配色。
// 优先级：先保留最大双眼前景覆盖，同量时再尽量保留背景覆盖。
// 前景与背景不能占同一印点，也不能并成同一条等色链；
// 横向相邻的前景、背景印点，其红绿蓝读数直线距离须达到设定的最小色距。
import { pixelGroups } from './union.js';
import { colorDistance2 } from './fine-options.js';
import { EPS } from './fine-visibility.js';

const SEARCH_BUDGET = 20000;
const FOREGROUND = 0;
const BACKGROUND = 1;
const CLASS_NAMES = ['foreground', 'background'];

function stripClass(depth, fine) {
  return depth >= fine.depthSplit ? FOREGROUND : BACKGROUND;
}

// 几何声明：每个可见条带在两只眼实际压到的整点，都归它所在色类“拥有”。
// 近层（前景）先声明；即使该条带最终没成对等色点，背景也不能占用它仍投影到的印点，
// 否则前景与背景会落到同一印点。同色类声明互不冲突。
function claimDots(records, fine) {
  const width = records.length;
  const dotClass = new Array(width);
  const ordered = records
    .filter(record => record.state === 'visible')
    // 色类优先（FOREGROUND=0 先于 BACKGROUND=1），同类内再按条带中心，保证前景几何先占。
    .sort((a, b) => stripClass(a.depth, fine) - stripClass(b.depth, fine) || a.center - b.center);
  for (const record of ordered) {
    const cls = stripClass(record.depth, fine);
    const touched = new Set();
    for (const candidate of record.candidates) touched.add(candidate.left).add(candidate.right);
    for (const dot of touched) if (dotClass[dot] === undefined) dotClass[dot] = cls;
  }
  return dotClass;
}

// 在增量并查集上为一条条带挑一对点：
// 异类几何拥有的印点不可用；两个印点若已分属同类的两条独立等色链，也不能借这对点位串链。
function pickPair(record, dotClass, groups, cls, linked) {
  for (const candidate of record.candidates) {
    if (candidate.left === candidate.right) continue;
    const leftClass = dotClass[candidate.left];
    const rightClass = dotClass[candidate.right];
    if (leftClass !== undefined && leftClass !== cls) continue;
    if (rightClass !== undefined && rightClass !== cls) continue;
    const leftUsed = linked.has(candidate.left);
    const rightUsed = linked.has(candidate.right);
    if (leftUsed && rightUsed && groups.root(candidate.left) !== groups.root(candidate.right)) continue;
    return candidate;
  }
  return null;
}

function place(records, cls, dotClass, groups, accepted, linked, dropReason) {
  for (const record of records) {
    const candidate = pickPair(record, dotClass, groups, cls, linked);
    if (!candidate) {
      record.dropReason = dropReason;
      continue;
    }
    groups.join(candidate.left, candidate.right);
    linked.add(candidate.left).add(candidate.right);
    // 回写实际选中的整点，避免记录残留量化阶段的“最佳候选”而与成片不一致。
    record.left = candidate.left;
    record.right = candidate.right;
    record.coverage = candidate.coverage;
    accepted.push({ center: record.center, cls, ...candidate });
  }
}

function buildSelection(records, fine) {
  const width = records.length;
  const dotClass = claimDots(records, fine);
  const groups = pixelGroups(width);
  const linked = new Set();
  const accepted = [];
  const visibleRecords = records.filter(record => record.state === 'visible');
  const foreground = visibleRecords.filter(record => stripClass(record.depth, fine) === FOREGROUND);
  const background = visibleRecords.filter(record => stripClass(record.depth, fine) === BACKGROUND);
  // 前景优先：所有可见前景条带都尝试落一对点，保证双眼前景覆盖最大。
  // 落不了对（整点自环、异类几何占点或会串起独立同色链）仍属“可见但没被保留”，不改判为实际不可见。
  place(foreground, FOREGROUND, dotClass, groups, accepted, linked, 'foreground-conflict');
  // 背景只能使用前景未几何拥有的印点；同类印点仅在已属同一条链时才可共享。
  place(background, BACKGROUND, dotClass, groups, accepted, linked, 'foreground-conflict');
  return accepted;
}

function buildComponents(accepted, width) {
  const groups = pixelGroups(width);
  for (const edge of accepted) groups.join(edge.left, edge.right);
  const roots = new Map();
  for (const edge of accepted) {
    const root = groups.root(edge.left);
    if (!roots.has(root)) roots.set(root, { root, cls: edge.cls, dots: new Set() });
    const component = roots.get(root);
    component.dots.add(edge.left);
    component.dots.add(edge.right);
  }
  return { groups, components: [...roots.values()].sort((a, b) => a.root - b.root) };
}

function buildConstraints(components) {
  const constraints = new Map(components.map(component => [component.root, new Set()]));
  for (const component of components) {
    for (const dot of component.dots) {
      for (const neighbor of [dot - 1, dot + 1]) {
        for (const other of components) {
          if (other.root === component.root || other.cls === component.cls) continue;
          if (other.dots.has(neighbor)) constraints.get(component.root).add(other.root);
        }
      }
    }
  }
  return constraints;
}

function legal(root, inkIndex, assignment, constraints, componentInks, fine) {
  const inks = componentInks.get(root);
  const color = inks[inkIndex];
  for (const neighborRoot of constraints.get(root)) {
    if (!Object.hasOwn(assignment, neighborRoot)) continue;
    const neighborColor = componentInks.get(neighborRoot)[assignment[neighborRoot]];
    if (colorDistance2(color, neighborColor) < fine.minDistance2 - EPS) return false;
  }
  return true;
}

function solveCsp(components, constraints, componentInks, fine) {
  const assignment = {};
  let nodes = 0;
  function search(remaining) {
    if (remaining.length === 0) return true;
    let chosenIndex = 0;
    let chosen = remaining[0];
    let bestSize = Number.POSITIVE_INFINITY;
    for (let index = 0; index < remaining.length; index += 1) {
      const component = remaining[index];
      const options = componentInks.get(component.root).filter((_, inkIndex) => legal(component.root, inkIndex, assignment, constraints, componentInks, fine)).length;
      if (options < bestSize) {
        bestSize = options;
        chosen = component;
        chosenIndex = index;
      }
    }
    if (bestSize === 0) return false;
    const rest = remaining.filter((_, index) => index !== chosenIndex);
    const inks = componentInks.get(chosen.root);
    for (let inkIndex = 0; inkIndex < inks.length; inkIndex += 1) {
      if (!legal(chosen.root, inkIndex, assignment, constraints, componentInks, fine)) continue;
      nodes += 1;
      if (nodes > SEARCH_BUDGET) return false;
      assignment[chosen.root] = inkIndex;
      if (search(rest)) return true;
      delete assignment[chosen.root];
    }
    return false;
  }
  return search(components) ? assignment : null;
}

function attempt(accepted, width, fine, records) {
  const { groups, components } = buildComponents(accepted, width);
  const constraints = buildConstraints(components);
  const componentInks = new Map(components.map(component => [
    component.root,
    component.cls === FOREGROUND ? fine.foregroundInks : fine.backgroundInks,
  ]));
  const assignment = solveCsp(components, constraints, componentInks, fine);
  if (!assignment) return null;
  const retained = new Set(accepted.map(edge => edge.center));
  for (const record of records) {
    record.retained = retained.has(record.center);
    if (record.state === 'visible' && !record.retained && !record.dropReason) record.dropReason = 'color-conflict';
  }
  return { groups, components, assignment, componentInks, accepted };
}

// 在无法配色时，丢掉当前背景贡献里覆盖量最小的一对（前景永不因配色被丢）。
function dropSmallestBackground(accepted) {
  let targetIndex = -1;
  for (let index = 0; index < accepted.length; index += 1) {
    const edge = accepted[index];
    if (edge.cls !== BACKGROUND) continue;
    const target = targetIndex === -1 ? null : accepted[targetIndex];
    if (target === null
      || edge.coverage < target.coverage - EPS
      || (Math.abs(edge.coverage - target.coverage) <= EPS
        && (edge.left < target.left || (edge.left === target.left && edge.right < target.right)))) {
      targetIndex = index;
    }
  }
  if (targetIndex === -1) return false;
  accepted.splice(targetIndex, 1);
  return true;
}

export function selectFine(records, fine) {
  let accepted = buildSelection(records, fine);
  let solution = attempt(accepted, records.length, fine, records);
  while (!solution) {
    if (!dropSmallestBackground(accepted)) break;
    for (const record of records) {
      record.retained = false;
      if (record.dropReason === 'color-conflict') delete record.dropReason;
    }
    solution = attempt(accepted, records.length, fine, records);
  }
  if (!solution) {
    // 兜底：理论上单色类自身恒可配色，这里保证任何极端输入下状态与成片仍一致。
    for (const record of records) {
      record.retained = false;
      if (record.state === 'visible' && !record.dropReason) record.dropReason = 'color-conflict';
    }
    accepted = [];
  }
  const stats = { outside: 0, occluded: 0, visibleDropped: 0, printed: 0 };
  for (const record of records) {
    if (record.state === 'outside') stats.outside += 1;
    else if (record.state === 'occluded') stats.occluded += 1;
    else if (record.retained) stats.printed += 1;
    else stats.visibleDropped += 1;
  }
  stats.foregroundCoverage = records
    .filter(record => record.retained && stripClass(record.depth, fine) === FOREGROUND)
    .reduce((sum, record) => sum + record.coverage, 0);
  stats.backgroundCoverage = records
    .filter(record => record.retained && stripClass(record.depth, fine) === BACKGROUND)
    .reduce((sum, record) => sum + record.coverage, 0);
  stats.foregroundInks = fine.foregroundInks.length;
  stats.backgroundInks = fine.backgroundInks.length;
  const dotInks = new Array(records.length);
  if (solution) {
    for (const component of solution.components) {
      const color = solution.componentInks.get(component.root)[solution.assignment[component.root]];
      for (const dot of component.dots) dotInks[dot] = color;
    }
  }
  return { records, stats, dotInks, classOf: depth => CLASS_NAMES[stripClass(depth, fine)] };
}
