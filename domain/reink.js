import { spreadInk } from './bleed.js';
import { parseRegions, regionCellCount } from './regions.js';

const NEIGHBOUR_OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function layout(input) {
  const { width, height, chainOf, chainInk, inkOfCell, chainCells: givenCells } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('画幅须为正整数');
  if (!chainOf || chainOf.length !== width * height) throw new Error('等色链图须覆盖整幅画');
  const cellCount = width * height;
  let chainCount;
  if (chainInk) {
    if (!Array.isArray(chainInk) && !ArrayBuffer.isView(chainInk)) throw new Error('链原色须为数组');
    chainCount = chainInk.length;
  } else {
    chainCount = 0;
    for (const id of chainOf) {
      if (!Number.isInteger(id) || id < 0) throw new Error('链编号须为非负整数');
      chainCount = Math.max(chainCount, id + 1);
    }
  }
  for (const id of chainOf) if (!Number.isInteger(id) || id < 0 || id >= chainCount) throw new Error('链编号超出范围');
  const chainCells = givenCells ?? Array.from({ length: chainCount }, () => []);
  if (givenCells) {
    if (givenCells.length !== chainCount) throw new Error('链点集数量须与链数一致');
    const seen = new Int32Array(cellCount);
    for (let id = 0; id < chainCount; id += 1) {
      for (const cell of givenCells[id]) {
        if (!Number.isInteger(cell) || cell < 0 || cell >= cellCount || chainOf[cell] !== id) throw new Error('链点集与链图不符');
        seen[cell] += 1;
      }
    }
    for (let cell = 0; cell < cellCount; cell += 1) if (seen[cell] !== 1) throw new Error('链点集须恰好覆盖每点一次');
  } else {
    for (let cell = 0; cell < cellCount; cell += 1) chainCells[chainOf[cell]].push(cell);
  }
  const ink = new Uint8Array(chainCount);
  if (chainInk) {
    for (let id = 0; id < chainCount; id += 1) {
      if (chainInk[id] !== 0 && chainInk[id] !== 1) throw new Error('链原色须为墨或白');
      ink[id] = chainInk[id];
    }
    if (inkOfCell) {
      for (let cell = 0; cell < cellCount; cell += 1) {
        if (inkOfCell[cell] !== 0 && inkOfCell[cell] !== 1) throw new Error('原图点色须为墨或白');
        if (inkOfCell[cell] !== ink[chainOf[cell]]) throw new Error(`等色链 ${chainOf[cell]} 在原图上并非同色`);
      }
    }
  } else {
    if (!inkOfCell) throw new Error('须给出各链原色或整幅原图点色');
    for (let id = 0; id < chainCount; id += 1) {
      let value = null;
      for (const cell of chainCells[id]) {
        if (inkOfCell[cell] !== 0 && inkOfCell[cell] !== 1) throw new Error('原图点色须为墨或白');
        if (value === null) value = inkOfCell[cell];
        else if (value !== inkOfCell[cell]) throw new Error(`等色链 ${id} 在原图上并非同色`);
      }
      ink[id] = value ?? 0;
    }
  }
  return { width, height, cellCount, chainCount, chainCells, chainInk: ink };
}

function parseCalibration(calibration, width, height) {
  if (calibration === undefined || calibration === null) return null;
  const { start, points } = calibration;
  const first = start === 'black' ? 1 : start === 'white' ? 0 : null;
  if (first === null) throw new Error('交替起色须为 black 或 white');
  if (!Array.isArray(points) || points.length === 0) throw new Error('交替检验须至少给出一个校准点');
  const expected = new Map();
  const parsed = points.map((point, index) => {
    if (!Array.isArray(point) || point.length !== 2) throw new Error(`校准点 ${index} 须为 [x, y]`);
    const [x, y] = point;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= width || y < 0 || y >= height) throw new Error(`校准点 ${index} 超出图幅`);
    const cell = y * width + x;
    if (expected.has(cell)) throw new Error('校准点不可重复');
    const want = index % 2 === 0 ? first : 1 - first;
    expected.set(cell, want);
    return { x, y, cell, expected: want };
  });
  return { points: parsed, expected };
}

export function solveReink(input) {
  const { allowed, regions: regionInput, calibration, relax = {} } = input;
  const { width, height, cellCount, chainCount, chainCells, chainInk } = layout(input);
  const regions = parseRegions(regionInput, width, height);
  const calib = parseCalibration(calibration, width, height);
  const skipRegion = relax.skipRegion ?? null;
  const skipAllRegions = Boolean(relax.skipAllRegions);
  const skipAlternation = Boolean(relax.skipAlternation);
  if ([skipRegion !== null, skipAllRegions, skipAlternation].filter(Boolean).length > 1) throw new Error('停用须每次只选一项');
  if (skipRegion !== null && (!Number.isInteger(skipRegion) || skipRegion < 0 || skipRegion >= regions.length)) throw new Error('停用分区编号超出范围');
  const regionActive = index => !skipAllRegions && index !== skipRegion;
  if (!Array.isArray(allowed)) throw new Error('可选链须为列表');
  const allowedChains = new Set();
  for (const id of allowed) {
    if (!Number.isInteger(id) || id < 0 || id >= chainCount) throw new Error('可选链编号超出范围');
    if (chainCells[id].length > 0) allowedChains.add(id);
  }

  const chainOf = input.chainOf;

  const cellRegions = Array.from({ length: cellCount }, () => []);
  regions.forEach(region => {
    for (let y = region.y0; y <= region.y1; y += 1) for (let x = region.x0; x <= region.x1; x += 1) cellRegions[y * width + x].push(region.index);
  });
  const regionTotal = regions.map(regionCellCount);
  const calibrationExpected = calib?.expected ?? null;

  const cellNeighbours = new Int32Array(cellCount * 5);
  const neighbourCount = new Uint8Array(cellCount);
  for (let cell = 0; cell < cellCount; cell += 1) {
    const x = cell % width;
    const y = Math.floor(cell / width);
    let count = 0;
    cellNeighbours[cell * 5 + count] = cell;
    count += 1;
    for (const [dx, dy] of NEIGHBOUR_OFFSETS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      cellNeighbours[cell * 5 + count] = ny * width + nx;
      count += 1;
    }
    neighbourCount[cell] = count;
  }

  // multiplicity footprint: how many of the chain's cells cover each cell
  const footprintCache = new Map();
  function footprint(chain) {
    let entry = footprintCache.get(chain);
    if (entry) return entry;
    const multiplicities = new Map();
    for (const cell of chainCells[chain]) {
      for (let i = 0; i < neighbourCount[cell]; i += 1) {
        const other = cellNeighbours[cell * 5 + i];
        multiplicities.set(other, (multiplicities.get(other) ?? 0) + 1);
      }
    }
    entry = [...multiplicities];
    footprintCache.set(chain, entry);
    return entry;
  }

  const plate = new Uint8Array(cellCount);
  for (let cell = 0; cell < cellCount; cell += 1) plate[cell] = chainInk[chainOf[cell]];
  const paperCount = new Uint8Array(cellCount);
  for (let cell = 0; cell < cellCount; cell += 1) {
    let count = 0;
    for (let i = 0; i < neighbourCount[cell]; i += 1) count += plate[cellNeighbours[cell * 5 + i]];
    paperCount[cell] = count;
  }
  const chainPaperBlack = new Int32Array(chainCount);
  for (let cell = 0; cell < cellCount; cell += 1) if (paperCount[cell] > 0) chainPaperBlack[chainOf[cell]] += 1;
  const regionBlack = new Int32Array(regions.length);
  for (let cell = 0; cell < cellCount; cell += 1) {
    if (paperCount[cell] === 0) continue;
    for (const index of cellRegions[cell]) regionBlack[index] += 1;
  }
  const splitSet = new Set();
  function refreshSplit(chain) {
    const size = chainCells[chain].length;
    if (size > 0 && chainPaperBlack[chain] > 0 && chainPaperBlack[chain] < size) splitSet.add(chain);
    else splitSet.delete(chain);
  }
  for (let chain = 0; chain < chainCount; chain += 1) refreshSplit(chain);
  const flipState = new Uint8Array(chainCount);

  function toggle(chain) {
    const sign = (chainInk[chain] ? -1 : 1) * (flipState[chain] ? -1 : 1);
    const entry = footprint(chain);
    const touchedOwners = new Set([chain]);
    for (const cell of chainCells[chain]) plate[cell] ^= 1;
    for (const [cell, multiplicity] of entry) {
      const wasBlack = paperCount[cell] > 0;
      paperCount[cell] += sign * multiplicity;
      const isBlack = paperCount[cell] > 0;
      if (wasBlack === isBlack) continue;
      const owner = chainOf[cell];
      touchedOwners.add(owner);
      chainPaperBlack[owner] += isBlack ? 1 : -1;
      for (const index of cellRegions[cell]) regionBlack[index] += isBlack ? 1 : -1;
    }
    for (const owner of touchedOwners) refreshSplit(owner);
    flipState[chain] ^= 1;
  }

  // Reading order (画面读序) over the chains the operator allowed recolouring.
  const rank = [...allowedChains].sort((a, b) => chainCells[a][0] - chainCells[b][0] || a - b);
  const rankIndex = new Int32Array(chainCount).fill(chainCount);
  rank.forEach((chain, index) => { rankIndex[chain] = index; });

  function firstSplit() {
    let best = -1;
    for (const chain of splitSet) if (best === -1 || rankIndex[chain] < rankIndex[best]) best = chain;
    return best;
  }
  function firstCalibrationViolation() {
    if (calibrationExpected === null || skipAlternation) return null;
    for (const point of calib.points) {
      if ((paperCount[point.cell] > 0 ? 1 : 0) !== point.expected) return point;
    }
    return null;
  }
  function firstRegionViolation() {
    for (let index = 0; index < regions.length; index += 1) {
      if (!regionActive(index)) continue;
      if (regionBlack[index] < regions[index].min || regionBlack[index] > regions[index].max) return regions[index];
    }
    return null;
  }
  function firstViolation() {
    const split = firstSplit();
    if (split !== -1) return { chain: split };
    const point = firstCalibrationViolation();
    if (point) return { point };
    const region = firstRegionViolation();
    if (region) return { region };
    return null;
  }

  // Any completion from the current state that fixes the violation must flip at least
  // one chain whose plate cells sit within one step of the violated cells (or the
  // violated chain itself, or any chain inside a violated region).
  function fixersFor(violation) {
    const fixers = new Set();
    if ('chain' in violation) {
      const chain = violation.chain;
      for (const cell of chainCells[chain]) {
        for (let i = 0; i < neighbourCount[cell]; i += 1) {
          const owner = chainOf[cellNeighbours[cell * 5 + i]];
          if (allowedChains.has(owner)) fixers.add(owner);
        }
      }
    } else if ('point' in violation) {
      const cell = violation.point.cell;
      for (let i = 0; i < neighbourCount[cell]; i += 1) {
        const owner = chainOf[cellNeighbours[cell * 5 + i]];
        if (allowedChains.has(owner)) fixers.add(owner);
      }
    } else {
      const region = violation.region;
      for (let y = region.y0; y <= region.y1; y += 1) {
        for (let x = region.x0; x <= region.x1; x += 1) {
          const cell = y * width + x;
          for (let i = 0; i < neighbourCount[cell]; i += 1) {
            const owner = chainOf[cellNeighbours[cell * 5 + i]];
            if (allowedChains.has(owner)) fixers.add(owner);
          }
        }
      }
    }
    return [...fixers].sort((a, b) => rankIndex[a] - rankIndex[b]);
  }

  let bestFlips = Infinity;
  let bestSet = null;
  let expanded = 0;
  let exhausted = true;
  const nodeLimit = input.nodeLimit ?? 400_000;
  const timeLimitMs = input.timeLimitMs ?? 3000;
  const deadline = Date.now() + timeLimitMs;

  // Lexicographic tie-break over reading order: prefer the candidate that keeps the
  // earliest chain at the first differing position. Comparing only the union of the two
  // sets is enough (everything else is shared) and avoids a full rank scan.
  function betterThan(changed) {
    if (bestSet === null) return true;
    if (changed.size < bestFlips) return true;
    if (changed.size > bestFlips) return false;
    const differing = [];
    for (const chain of changed) if (!bestSet.has(chain)) differing.push(chain);
    for (const chain of bestSet) if (!changed.has(chain)) differing.push(chain);
    if (differing.length === 0) return false;
    differing.sort((a, b) => rankIndex[a] - rankIndex[b]);
    // unchanged at every earlier difference: the one that drops the earliest chain wins
    const firstChain = differing[0];
    return !changed.has(firstChain);
  }

  // Iterative DFS over "current violated condition -> candidate fixers". The applied
  // toggle set is a Set; every frame owns its own toggle, undone when the child frame
  // is exhausted. Flipping is commutative, so the search visits the same subset many
  // ways; a visited-set keyed on the applied toggle set skips repeats exactly.
  const applied = new Set();
  const frames = [];
  const visited = new Set();
  function visitedKey() {
    const parts = [];
    for (const chain of applied) parts.push(rankIndex[chain]);
    parts.sort((a, b) => a - b);
    return parts.join(',');
  }
  function pushFrame(violation) {
    frames.push({ fixers: fixersFor(violation), next: 0, chain: null });
  }
  // Cheap global fallbacks: every allowed chain uniformly black, or uniformly white.
  // Both are always paper-uniform; at least one may satisfy the remaining checks, and
  // they provide a finite bound that lets the search prune to a provable optimum.
  function tryUniform(value) {
    const changed = new Set();
    for (const chain of rank) if (chainInk[chain] !== value) changed.add(chain);
    for (const chain of changed) toggle(chain);
    if (firstViolation() === null && betterThan(changed)) {
      bestFlips = changed.size;
      bestSet = new Set(changed);
    }
    for (const chain of changed) toggle(chain);
  }
  tryUniform(0);
  tryUniform(1);

  // Greedy repair provides a strong incumbent cheaply: while a violation exists, flip
  // the surrounding chain that removes the most violations without creating new ones.
  // This is only a seed; the exact search below may still improve it.
  function greedySeed() {
    const changed = new Set();
    let guard = rank.length * 2 + 8;
    while (guard > 0) {
      const violation = firstViolation();
      if (violation === null) break;
      guard -= 1;
      let bestChain = -1;
      let bestGain = -1;
      const fixers = fixersFor(violation);
      const violationMagnitudeBefore = violationMagnitude();
      for (const candidate of fixers) {
        if (changed.has(candidate)) continue;
        toggle(candidate);
        const after = firstViolation() === null ? 0 : violationMagnitude();
        toggle(candidate);
        let gain = violationMagnitudeBefore - after;
        // lighter tie-break toward earlier chains so the seed already respects reading order
        gain += 1 / (rankIndex[candidate] + 2);
        if (gain > bestGain) {
          bestGain = gain;
          bestChain = candidate;
        }
      }
      if (bestChain < 0) break;
      toggle(bestChain);
      changed.add(bestChain);
    }
    if (firstViolation() === null && betterThan(changed)) {
      bestFlips = changed.size;
      bestSet = new Set(changed);
    }
    for (const chain of changed) toggle(chain);
  }
  // Magnitude, not just a yes/no count: a region that is 40 points over its maximum is
  // 40 units from feasibility, so a flip that removes 40 of them must score better than
  // one that removes 1. The exact search only needs the seed to be feasible, but scoring
  // by magnitude makes the greedy seed land much closer to the optimum.
  function violationMagnitude() {
    let magnitude = splitSet.size * 4;
    if (calibrationExpected !== null && !skipAlternation) {
      for (const point of calib.points) if ((paperCount[point.cell] > 0 ? 1 : 0) !== point.expected) magnitude += 4;
    }
    for (let index = 0; index < regions.length; index += 1) {
      if (!regionActive(index)) continue;
      const region = regions[index];
      if (regionBlack[index] > region.max) magnitude += regionBlack[index] - region.max;
      else if (regionBlack[index] < region.min) magnitude += region.min - regionBlack[index];
    }
    return magnitude;
  }
  greedySeed();

  const initial = firstViolation();
  if (initial === null) {
    if (betterThan(new Set())) {
      bestFlips = 0;
      bestSet = new Set();
    }
  } else {
    visited.add(visitedKey());
    pushFrame(initial);
  }
  while (frames.length > 0) {
    if (expanded >= nodeLimit || ((expanded & 4095) === 0 && Date.now() > deadline)) {
      exhausted = false;
      break;
    }
    const frame = frames[frames.length - 1];
    if (frame.chain !== null) {
      toggle(frame.chain);
      applied.delete(frame.chain);
      frame.chain = null;
    }
    if (frame.next >= frame.fixers.length) {
      frames.pop();
      continue;
    }
    const chain = frame.fixers[frame.next];
    frame.next += 1;
    if (applied.has(chain)) continue;
    if (applied.size + 1 > bestFlips) continue;
    expanded += 1;
    toggle(chain);
    applied.add(chain);
    frame.chain = chain;
    const key = visitedKey();
    if (visited.has(key)) {
      // identical toggle set was explored before; keep the frame's toggle so that the
      // parent frame's unwind logic stays consistent, and let the next iteration undo
      // it and try the next fixer.
      continue;
    }
    visited.add(key);
    const violation = firstViolation();
    if (violation === null) {
      if (betterThan(applied)) {
        bestFlips = applied.size;
        bestSet = new Set(applied);
      }
      continue;
    }
    if (applied.size + 1 > bestFlips) continue;
    pushFrame(violation);
  }
  while (frames.length > 0) {
    const frame = frames.pop();
    if (frame.chain !== null) { toggle(frame.chain); applied.delete(frame.chain); }
  }

  const diagnostics = {
    chainCount,
    allowed: allowedChains.size,
    expanded,
    complete: exhausted,
    relaxed: { skipAllRegions, skipRegion, skipAlternation },
  };

  if (bestSet === null) {
    const reasons = [];
    for (let index = 0; index < regions.length; index += 1) {
      if (!regionActive(index)) continue;
      const region = regions[index];
      if (regionBlack[index] < region.min || regionBlack[index] > region.max) reasons.push(`分区 ${index} 的点数无法落在要求的 [${region.min}, ${region.max}] 内`);
    }
    if (firstCalibrationViolation()) reasons.push('校准点的起色要求无法由可选链满足');
    const split = firstSplit();
    if (split !== -1) reasons.push(`等色链 ${split} 在纸样上一头染黑一头仍白，且其附近没有可改动的链`);
    if (!exhausted) reasons.push(`搜索在 ${timeLimitMs} 毫秒或 ${nodeLimit} 节点上限处停止，未找到可行版`);
    if (reasons.length === 0) reasons.push('可选链的任何取值组合都不能同时满足分区点数、等色链整链与起色交替');
    return { feasible: false, ...diagnostics, reasons, message: `无解：${reasons.join('；')}` };
  }

  const finalPlate = new Uint8Array(cellCount);
  for (let chain = 0; chain < chainCount; chain += 1) for (const cell of chainCells[chain]) finalPlate[cell] = chainInk[chain];
  for (const chain of bestSet) for (const cell of chainCells[chain]) finalPlate[cell] ^= 1;
  const paper = spreadInk(finalPlate, width, height);
  const regionCounts = regions.map((region, index) => {
    let black = 0;
    for (let y = region.y0; y <= region.y1; y += 1) for (let x = region.x0; x <= region.x1; x += 1) black += paper[y * width + x];
    return { index, black, min: region.min, max: region.max, disabled: !regionActive(index), total: regionTotal[index] };
  });
  const calibrationPoints = calib ? calib.points.map(point => ({
    x: point.x,
    y: point.y,
    expected: point.expected,
    actual: paper[point.cell],
    ok: skipAlternation || paper[point.cell] === point.expected,
  })) : null;
  return {
    feasible: true,
    ...diagnostics,
    changes: bestSet.size,
    changedChains: [...bestSet].sort((a, b) => rankIndex[a] - rankIndex[b]),
    keepChains: rank.filter(chain => !bestSet.has(chain)),
    plate: finalPlate,
    paper,
    regionCounts,
    calibration: calibrationPoints,
    skippedAlternation: skipAlternation,
    disabledRegions: skipAllRegions ? regions.map(region => region.index) : skipRegion === null ? [] : [skipRegion],
    originalInk: chainInk,
  };
}
