import { wrapColumn } from './cylinder.js';

/**
 * 灯罩粘缝工单。
 * candidates：不重复的候选粘缝起列，数组顺序即工单序号（从 0 起）。
 * seamWidth：所有缝带共同的正整数宽度。
 * pieces：必须印成的片数；选几道缝就切成几片（只选一道缝时就是一片）。
 * minWidth/maxWidth：每片有效印宽的允许上下限，均取等。
 * protection：可选保护源点 [{ row?, x, weight }]，weight 为正整数，
 *             未指定的源点按权重零计算；省略 row 时按第 0 行处理。
 */
export function validateLampOrder(width, height, order) {
  if (!order || typeof order !== 'object') throw new TypeError('缺少灯罩工单');
  const { candidates, seamWidth, pieces, minWidth, maxWidth } = order;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new RangeError('工单至少需要一个候选粘缝起列');
  }
  if (candidates.some(start => !Number.isInteger(start) || start < 0 || start >= width)) {
    throw new RangeError(`候选粘缝起列须为 0 至 ${width - 1} 之间的原图列号`);
  }
  if (new Set(candidates).size !== candidates.length) {
    throw new RangeError('候选粘缝起列不得重复');
  }
  if (!Number.isInteger(seamWidth) || seamWidth < 1) {
    throw new RangeError('共同缝宽须为正整数');
  }
  if (!Number.isInteger(pieces) || pieces < 1) {
    throw new RangeError('片数须为正整数');
  }
  if (pieces > candidates.length) {
    throw new RangeError('候选粘缝起列数量少于要求片数，无法成单');
  }
  if (!Number.isInteger(minWidth) || !Number.isInteger(maxWidth) || minWidth < 0 || maxWidth < minWidth) {
    throw new RangeError('每片有效印宽的最小/最大值须为非负整数，且下限不大于上限');
  }
  const protection = normalizeProtection(width, height, order.protection);
  return { ...order, protection };
}

export function normalizeProtection(width, height, protection) {
  if (protection == null) return [];
  if (!Array.isArray(protection)) throw new RangeError('保护源点须为数组');
  return protection.map(entry => {
    if (typeof entry !== 'object' || entry == null) throw new RangeError('保护源点格式无效');
    const row = entry.row ?? 0;
    const { x, weight } = entry;
    if (!Number.isInteger(row) || row < 0 || row >= height) {
      throw new RangeError(`保护源点行号须在 0 至 ${height - 1} 之间`);
    }
    if (!Number.isInteger(x) || x < 0 || x >= width) {
      throw new RangeError(`保护源点列号须在 0 至 ${width - 1} 之间`);
    }
    if (!Number.isInteger(weight) || weight < 1) throw new RangeError('保护权重须为正整数');
    return { row, x, weight };
  });
}

/**
 * 候选子集枚举：返回工单候选下标的组合，每个组合内下标按工单顺序递增。
 * 选中缝数固定等于要求片数。
 */
export function enumerateSelections(candidateCount, pieceCount) {
  const selections = [];
  const pick = (start, chosen) => {
    if (chosen.length === pieceCount) {
      selections.push(chosen.slice());
      return;
    }
    for (let index = start; index < candidateCount; index += 1) {
      chosen.push(index);
      pick(index + 1, chosen);
      chosen.pop();
    }
  };
  pick(0, []);
  return selections;
}

/**
 * 计算一套缝在整圈上的缝带与片区间。
 * 缝带从起列按列号递增覆盖 seamWidth 列，越过原图右边后按周长折回；
 * 相邻缝带起点之间沿列号递增方向的空隙（扣除缝宽）就是一片的有效印宽。
 * width < 0 的片区间表示缝带相互重叠。
 */
export function seamLayout(starts, seamWidth, width) {
  const bands = starts
    .map(start => ({ start: wrapColumn(start, width), width: seamWidth }))
    .sort((a, b) => a.start - b.start);
  const seamColumns = new Set();
  const seamRuns = bands.map(band => {
    const columns = Array.from({ length: seamWidth }, (_, offset) => wrapColumn(band.start + offset, width));
    for (const column of columns) seamColumns.add(column);
    return { start: band.start, width: seamWidth, columns };
  });
  const pieces = bands.map((band, index) => {
    const next = bands[(index + 1) % bands.length];
    const distance = bands.length === 1 ? width : wrapColumn(next.start - band.start, width);
    const effectiveWidth = distance - seamWidth;
    const columns = effectiveWidth > 0
      ? Array.from({ length: effectiveWidth }, (_, offset) => wrapColumn(band.start + seamWidth + offset, width))
      : [];
    return {
      id: index,
      afterSeamStart: band.start,
      nextSeamStart: next.start,
      width: effectiveWidth,
      columns,
    };
  });
  const pieceMap = new Int32Array(width).fill(-1);
  for (const piece of pieces) {
    for (const column of piece.columns) pieceMap[column] = piece.id;
  }
  return { bands: seamRuns, pieces, seamColumns, pieceMap };
}

/**
 * 把一行的整圈扫描结果按所选缝带分类，给出每对印点的落缝/分片状态。
 */
export function classifyLink(link, layout) {
  const inSeamLeft = layout.seamColumns.has(link.left);
  const inSeamRight = layout.seamColumns.has(link.right);
  const pieceLeft = layout.pieceMap[link.left];
  const pieceRight = layout.pieceMap[link.right];
  const samePiece = !inSeamLeft && !inSeamRight && pieceLeft >= 0 && pieceLeft === pieceRight;
  const survives = link.visible && samePiece;
  let reason = 'paired';
  if (!link.visible) reason = 'occluded';
  else if (inSeamLeft || inSeamRight) reason = 'seam';
  else if (!samePiece) reason = 'split';
  return {
    ...link,
    inSeamLeft,
    inSeamRight,
    pieceLeft: pieceLeft < 0 ? null : pieceLeft,
    pieceRight: pieceRight < 0 ? null : pieceRight,
    samePiece,
    survives,
    reason,
  };
}

/**
 * 选优比较：保护权重和降序 → 保住总对数降序 →
 * 各套所选候选的工单序号升序元组逐位比较，首个不同序号更小者优先。
 */
export function compareSelections(a, b) {
  if (b.protectedWeight !== a.protectedWeight) return b.protectedWeight - a.protectedWeight;
  if (b.pairs !== a.pairs) return b.pairs - a.pairs;
  const length = Math.min(a.ticketIndices.length, b.ticketIndices.length);
  for (let index = 0; index < length; index += 1) {
    if (a.ticketIndices[index] !== b.ticketIndices[index]) {
      return a.ticketIndices[index] - b.ticketIndices[index];
    }
  }
  return 0;
}
