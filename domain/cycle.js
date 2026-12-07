import { geometry } from './geometry.js';
import { disparity } from './disparity.js';
import { project } from './projection.js';
import { eyeOwners } from './visibility.js';
import { pixelGroups } from './union.js';
import { dotIndex } from './seed.js';
import { palettes } from './palette.js';
import { BigIntDinic } from './mincut.js';

export const DARK_GRAY = 20;
export const LIGHT_GRAY = 240;
export const EYES = ['left', 'right'];

// 现有灰阶调色板（mono）的四个灰值为 20/89/174/240，
// 每个灰值换成较近的两级灰之一：索引 0/1 -> 20，2/3 -> 240。
export function bitToGray(bit) {
  return bit === 1 ? LIGHT_GRAY : DARK_GRAY;
}
export function grayToBit(gray) {
  return gray - DARK_GRAY <= LIGHT_GRAY - gray ? 0 : 1;
}

function monoReferenceBit(seed, rootColumn, row) {
  const gray = palettes.mono[dotIndex(seed, rootColumn, row) % palettes.mono.length][0];
  return grayToBit(gray);
}

export function normalizeCycleOptions(options, width) {
  if (!options || !Number.isInteger(options.seed)) throw new Error('无效随机种子');
  const optics = geometry(width, options); // 校验间距 12..width-1、幅度 0..0.48
  return { period: optics.period, relief: optics.relief, seed: options.seed };
}

// 对一帧做横向整数投影与同眼近处遮挡分析，并按有效等色对建等价类。
// 缺测像素（present=0）不生成候选，因此既不投影也不参与遮挡竞争。
export function analyzeCycleFrame(frame, seed, optics) {
  const { width: W, height: H, depth, present } = frame;
  const total = W * H;
  const compOf = new Int32Array(total); // 每个印点 -> 所在等价类的根印点线性下标
  const refBitOfPixel = new Int8Array(total);
  const sourceAt = new Map(); // 源像素线性下标 -> 候选分析
  const rows = [];

  for (let y = 0; y < H; y += 1) {
    const rowStart = y * W;
    const candidates = [];
    for (let x = 0; x < W; x += 1) {
      const p = rowStart + x;
      if (!present[p]) continue;
      const d = depth[p];
      if (!Number.isFinite(d) || d < 0 || d > 1) throw new Error('深度数据须介于 0 与 1');
      const sep = disparity(d, optics);
      const proj = project(x, sep);
      candidates.push({
        center: x,
        row: y,
        depth: d,
        left: proj.left,
        right: proj.right,
        dotLeft: rowStart + proj.left,
        dotRight: rowStart + proj.right,
      });
    }
    const leftOwners = eyeOwners(W, candidates, 'left');
    const rightOwners = eyeOwners(W, candidates, 'right');
    const groups = pixelGroups(W);
    const rowCandidates = [];
    for (const candidate of candidates) {
      candidate.visLeft = candidate.left >= 0 && candidate.left < W && leftOwners[candidate.left] === candidate.center;
      candidate.visRight = candidate.right >= 0 && candidate.right < W && rightOwners[candidate.right] === candidate.center;
      candidate.linked = candidate.visLeft && candidate.visRight;
      rowCandidates.push(candidate);
      sourceAt.set(rowStart + candidate.center, candidate);
      // 只有双眼都实际可见的源点才建立等色点对；单眼可见不连另一端。
      if (candidate.linked) groups.join(candidate.left, candidate.right);
    }
    for (let x = 0; x < W; x += 1) {
      const rootColumn = groups.root(x);
      const rootLinear = rowStart + rootColumn;
      compOf[rowStart + x] = rootLinear;
      refBitOfPixel[rowStart + x] = monoReferenceBit(seed, rootColumn, y);
    }
    rows.push({ row: y, candidates: rowCandidates });
  }

  const sizeOf = new Map();
  const minPixelOf = new Map();
  for (let p = 0; p < total; p += 1) {
    const root = compOf[p];
    sizeOf.set(root, (sizeOf.get(root) ?? 0) + 1);
    const previous = minPixelOf.get(root);
    if (previous === undefined || p < previous) minPixelOf.set(root, p);
  }
  const components = new Map();
  for (const root of sizeOf.keys()) {
    components.set(root, {
      root,
      size: sizeOf.get(root),
      minPixel: minPixelOf.get(root),
      refBit: refBitOfPixel[root],
    });
  }
  return { width: W, height: H, compOf, refBitOfPixel, components, sourceAt, rows };
}

function validateMarkers(markers, frameCount, width, height) {
  if (!Array.isArray(markers)) throw new Error('编号数据无效');
  if (markers.length > 8) throw new Error('最多可给 8 处表面点编号');
  const occupied = new Set();
  markers.forEach((marker, index) => {
    const tracks = marker?.tracks;
    if (!Array.isArray(tracks) || tracks.length !== frameCount) {
      throw new Error(`编号 ${index + 1} 的逐帧标注数量须为 ${frameCount}`);
    }
    tracks.forEach((coord, frameIndex) => {
      if (coord === null || coord === undefined) return;
      const { x, y } = coord;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) {
        throw new Error(`编号 ${index + 1} 在第 ${frameIndex + 1} 帧的标注坐标超出图像范围`);
      }
      const key = `${frameIndex}:${y * width + x}`;
      if (occupied.has(key)) {
        throw new Error(`第 ${frameIndex + 1} 帧坐标 (${x}, ${y}) 已标注给另一个编号，同一源像素只能标一个编号`);
      }
      occupied.add(key);
    });
  });
}

function makeFramePixels(analysis, bitsByRoot) {
  const { width, height, compOf } = analysis;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const chosenBits = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p += 1) {
    const root = compOf[p];
    const bit = bitsByRoot.has(root) ? bitsByRoot.get(root) : analysis.refBitOfPixel[p];
    chosenBits[p] = bit;
    const gray = bitToGray(bit);
    pixels.set([gray, gray, gray, 255], p * 4);
  }
  return { pixels, chosenBits };
}

// 求解整段循环稿。
// frames: decodeCycleFrame 得到的帧数组（2–16，同尺寸）。
// options: { period, relief, seed }，沿用单图入口的参数与校验。
// markers: [{ label?, tracks: Array<{x,y}|null> }]，最多 8 个，tracks 长度=帧数。
export function solveCycle(frames, options, markers = []) {
  if (!Array.isArray(frames) || frames.length < 2 || frames.length > 16) {
    throw new Error('循环制版需要 2 至 16 张同尺寸深度图');
  }
  const width = frames[0].width;
  const height = frames[0].height;
  for (const frame of frames) {
    if (!frame || frame.width !== width || frame.height !== height) throw new Error('各帧深度图必须尺寸相同');
  }
  const opts = normalizeCycleOptions(options, width);
  validateMarkers(markers, frames.length, width, height);

  const analyses = frames.map(frame => analyzeCycleFrame(frame, opts.seed, opts));
  const frameCount = frames.length;
  const pixelCount = width * height;
  const totalPixels = pixelCount * frameCount;

  // 构造每个循环切换上的编号-眼睛比较项。
  const transitions = [];
  for (let t = 0; t < frameCount; t += 1) {
    const fromFrame = t;
    const toFrame = (t + 1) % frameCount;
    const comparisons = [];
    markers.forEach((marker, markerIndex) => {
      for (const eye of EYES) {
        const fromCoord = marker.tracks[fromFrame];
        const toCoord = marker.tracks[toFrame];
        const record = {
          marker: markerIndex + 1,
          label: marker.label ?? '',
          eye,
          fromFrame,
          toFrame,
          status: 'counted',
          reason: '',
          changed: false,
        };
        if (!fromCoord || !toCoord) {
          record.status = 'no-track';
          const missingFrames = [!fromCoord ? fromFrame + 1 : null, !toCoord ? toFrame + 1 : null].filter(Boolean);
          record.reason = `第 ${missingFrames.join('、')} 帧未标注该表面点`;
          comparisons.push(record);
          continue;
        }
        const fromSource = analyses[fromFrame].sourceAt.get(fromCoord.y * width + fromCoord.x);
        const toSource = analyses[toFrame].sourceAt.get(toCoord.y * width + toCoord.x);
        if (!fromSource || !toSource) {
          record.status = 'missing';
          const missingFrames = [!fromSource ? fromFrame + 1 : null, !toSource ? toFrame + 1 : null].filter(Boolean);
          record.reason = `第 ${missingFrames.join('、')} 帧该坐标为全透明缺测表面`;
          comparisons.push(record);
          continue;
        }
        const visibleKey = eye === 'left' ? 'visLeft' : 'visRight';
        if (!fromSource[visibleKey] || !toSource[visibleKey]) {
          record.status = 'occluded';
          const blockedFrames = [!fromSource[visibleKey] ? fromFrame + 1 : null, !toSource[visibleKey] ? toFrame + 1 : null].filter(Boolean);
          record.reason = `第 ${blockedFrames.join('、')} 帧该眼被同眼更近表面遮挡或越界`;
          comparisons.push(record);
          continue;
        }
        const fromDot = eye === 'left' ? fromSource.dotLeft : fromSource.dotRight;
        const toDot = eye === 'left' ? toSource.dotLeft : toSource.dotRight;
        record.fromDot = fromDot;
        record.toDot = toDot;
        record.fromRoot = analyses[fromFrame].compOf[fromDot];
        record.toRoot = analyses[toFrame].compOf[toDot];
        comparisons.push(record);
      }
    });
    transitions.push({ fromFrame, toFrame, comparisons });
  }

  // 收集可自由选择的等价类节点（仅第 1..F-1 帧中被有效比较触及的类）。
  // 首帧按规格固定为两级灰参考稿，不参与优化。
  const nodeKey = (frameIndex, root) => `${frameIndex}:${root}`;
  const nodeIndexByKey = new Map();
  const activeNodes = [];
  const factors = []; // { type:'pair', a, b } 或 { type:'fixed', node, fixedBit }

  const ensureNode = (frameIndex, root) => {
    const key = nodeKey(frameIndex, root);
    let index = nodeIndexByKey.get(key);
    if (index === undefined) {
      index = activeNodes.length;
      nodeIndexByKey.set(key, index);
      const component = analyses[frameIndex].components.get(root);
      activeNodes.push({ frameIndex, root, ...component });
    }
    return index;
  };

  for (const transition of transitions) {
    for (const record of transition.comparisons) {
      if (record.status !== 'counted') continue;
      const endpoints = [
        { frameIndex: record.fromFrame, root: record.fromRoot },
        { frameIndex: record.toFrame, root: record.toRoot },
      ];
      const frame0Endpoints = endpoints.filter(endpoint => endpoint.frameIndex === 0);
      if (frame0Endpoints.length === 1) {
        const fixed = frame0Endpoints[0];
        const free = endpoints.find(endpoint => endpoint.frameIndex !== 0);
        const fixedBit = analyses[0].components.get(fixed.root).refBit;
        factors.push({ type: 'fixed', node: ensureNode(free.frameIndex, free.root), fixedBit });
      } else if (frame0Endpoints.length === 0) {
        factors.push({
          type: 'pair',
          a: ensureNode(endpoints[0].frameIndex, endpoints[0].root),
          b: ensureNode(endpoints[1].frameIndex, endpoints[1].root),
        });
      }
      // 不可能出现两个端点都在首帧（F>=2 的循环切换）。
    }
  }

  const K = activeNodes.length;
  let chosenRootBits = new Map();
  let cutInfo = null;

  if (K > 0) {
    // 词法次序：帧序 -> 类内最小印点线性下标（即从上到下、从左到右首次出现）。
    const order = activeNodes
      .map((node, index) => ({ index, frameIndex: node.frameIndex, minPixel: node.minPixel }))
      .sort((a, b) => a.frameIndex - b.frameIndex || a.minPixel - b.minPixel || a.index - b.index);
    const lexRank = new Int32Array(K); // 节点 -> 词法位权序号（0 为最高位）
    order.forEach((item, rank) => { lexRank[item.index] = rank; });

    const M = 1n << BigInt(K); // 词法码取值区间 [0, M-1]
    const changeWeight = BigInt(totalPixels + 1) * M; // 一次变化压倒全部改动印点差异
    const dotWeight = M; // 一个改动印点 = D 的 1 个单位
    const source = K;
    const sink = K + 1;
    const dinic = new BigIntDinic(K + 2);

    activeNodes.forEach((node, index) => {
      const lexWeight = 1n << BigInt(K - 1 - lexRank[index]); // 取 240(bit1) 的词法惩罚
      const sizeCost = BigInt(node.size) * dotWeight;
      if (node.refBit === 0) {
        // x=1(240) 时付出 D 代价；词法惩罚也只在 x=1 时计入。
        dinic.addEdge(source, index, sizeCost + lexWeight);
        dinic.addEdge(index, sink, 0n);
      } else {
        // 参考为 240：x=0(20) 时付出 D 代价；词法惩罚仍在 x=1 侧。
        dinic.addEdge(source, index, lexWeight);
        dinic.addEdge(index, sink, sizeCost);
      }
    });

    for (const factor of factors) {
      if (factor.type === 'pair') {
        dinic.addUndirected(factor.a, factor.b, changeWeight);
      } else if (factor.fixedBit === 0) {
        // 与固定的首帧 20 不一致 => 自由节点取 240 时计一次变化。
        dinic.addEdge(source, factor.node, changeWeight);
      } else {
        // 与固定的首帧 240 不一致 => 自由节点取 20 时计一次变化。
        dinic.addEdge(factor.node, sink, changeWeight);
      }
    }

    dinic.maxFlow(source, sink);
    const reachable = dinic.reachable(source);
    // 源侧 = bit0(20)，汇侧 = bit1(240)。
    activeNodes.forEach((node, index) => {
      chosenRootBits.set(nodeKey(node.frameIndex, node.root), reachable[index] ? 0 : 1);
    });
    cutInfo = { nodeCount: K };
  }

  // 组装每帧成图（首帧直接取参考位；其余帧节点取优化结果，非活跃类取参考）。
  const frameOutputs = analyses.map((analysis, frameIndex) => {
    const bitsByRoot = new Map();
    for (const node of activeNodes) {
      if (node.frameIndex === frameIndex) {
        bitsByRoot.set(node.root, chosenRootBits.get(nodeKey(frameIndex, node.root)));
      }
    }
    const reference = makeFramePixels(analysis, new Map()); // 全参考
    const chosen = makeFramePixels(analysis, bitsByRoot);
    return {
      index: frameIndex,
      width,
      height,
      pixels: chosen.pixels,
      chosenBits: chosen.chosenBits,
      referencePixels: reference.pixels,
      referenceBits: analysis.refBitOfPixel.slice(),
      components: [...analysis.components.values()].map(component => ({ ...component })),
      rows: analysis.rows.map(row => ({
        row: row.row,
        candidates: row.candidates.map(candidate => ({ ...candidate })),
      })),
    };
  });

  // 用最终成图回算每个比较项的颜色与变化，并统计两个优化指标。
  let totalChanges = 0;
  let totalChangedDots = 0;
  for (const output of frameOutputs) {
    for (let p = 0; p < pixelCount; p += 1) {
      if (output.chosenBits[p] !== output.referenceBits[p]) totalChangedDots += 1;
    }
  }
  for (const transition of transitions) {
    let transitionChanges = 0;
    for (const record of transition.comparisons) {
      if (record.status !== 'counted') continue;
      const fromBit = frameOutputs[record.fromFrame].chosenBits[record.fromDot];
      const toBit = frameOutputs[record.toFrame].chosenBits[record.toDot];
      record.fromColor = bitToGray(fromBit);
      record.toColor = bitToGray(toBit);
      record.changed = fromBit !== toBit;
      if (record.changed) {
        totalChanges += 1;
        transitionChanges += 1;
      }
    }
    transition.changes = transitionChanges;
  }

  return {
    width,
    height,
    frameCount,
    options: opts,
    grays: { dark: DARK_GRAY, light: LIGHT_GRAY },
    frames: frameOutputs,
    transitions,
    markers: markers.map((marker, index) => ({ number: index + 1, label: marker.label ?? '', tracks: marker.tracks })),
    totalChanges,
    totalChangedDots,
    activeComponentCount: K,
    cutInfo,
  };
}

// 便于 UI 把某帧某源像素在某只眼里对应的印点颜色取出。
export function printColorAt(result, frameIndex, dot) {
  return bitToGray(result.frames[frameIndex].chosenBits[dot]);
}
