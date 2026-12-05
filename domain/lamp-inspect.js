/**
 * 灯罩点查：一律用原图坐标描述一个原图源点的命运。
 * 区分四类结论：
 *  - occluded：被某只眼的某处更近表面挡住（给出挡源与同位坐标）；
 *  - seam：至少一个印点端落入纯白粘缝带（给出缝起列、宽与 PNG 列）；
 *  - split：两端都能印却分属两片（给出各自片号与有效宽）；
 *  - paired：双眼可见、两端不在缝内且同属一片，正常出对并参与等色链。
 */
export function inspectLampPoint(plate, row, originalX) {
  const { width, height, rowLinks, layout, mapping, roots, originalPixels } = plate;
  if (!Number.isInteger(row) || row < 0 || row >= height) throw new RangeError('行号超出图像范围');
  if (!Number.isInteger(originalX) || originalX < 0 || originalX >= width) {
    throw new RangeError('原图列号超出图像范围');
  }
  const link = rowLinks[row][originalX];

  const describeEnd = (position, eye) => {
    const inSeam = layout.seamColumns.has(position);
    const pieceId = layout.pieceMap[position];
    const seam = inSeam ? layout.bands.find(band => band.columns.includes(position)) : null;
    return {
      eye,
      position,
      pngColumn: mapping.originalPng[position],
      inSeam,
      seamStart: seam ? seam.start : null,
      seamWidth: seam ? seam.width : null,
      pieceId: pieceId < 0 ? null : pieceId,
      piece: pieceId >= 0 ? layout.pieces[pieceId] : null,
    };
  };

  const left = describeEnd(link.left, 'left');
  const right = describeEnd(link.right, 'right');
  const blockerInfo = (owner, position, eye) => {
    if (owner == null) return null;
    const ownerLink = rowLinks[row][owner];
    return {
      eye,
      source: owner,
      depth: ownerLink.depth,
      separation: ownerLink.separation,
      position,
    };
  };

  const occlusion = {
    leftBlocker: blockerInfo(link.blockedByLeft, link.left, 'left'),
    rightBlocker: blockerInfo(link.blockedByRight, link.right, 'right'),
  };

  const root = roots[row][originalX];
  const colorOffset = (row * width + originalX) * 4;
  const color = {
    r: originalPixels[colorOffset],
    g: originalPixels[colorOffset + 1],
    b: originalPixels[colorOffset + 2],
    a: originalPixels[colorOffset + 3],
    chainRoot: root,
  };

  return {
    row,
    center: originalX,
    depth: link.depth,
    separation: link.separation,
    reason: link.reason,
    status: link.reason === 'paired' ? 'paired' : link.reason,
    survives: link.survives,
    link,
    left,
    right,
    occlusion,
    color,
  };
}

/**
 * 把点查证据格式化为单行中文说明，供界面输出；测试也可直接断言结构化字段。
 */
export function formatLampInspection(info) {
  const { row, center, depth, separation } = info;
  const endText = end => {
    const seamNote = end.inSeam ? `，入缝带（起列 ${end.seamStart}，宽 ${end.seamWidth}）` : '';
    const pieceNote = end.pieceId == null ? '' : `，属片 ${end.pieceId + 1}（有效宽 ${end.piece.width}）`;
    return `${end.eye === 'left' ? '左' : '右'}眼印点 @原列 ${end.position}（PNG 列 ${end.pngColumn}）${seamNote}${pieceNote}`;
  };
  const head = `第 ${row} 行 · 原图源点 ${center} · 深度 ${depth.toFixed(3)} · 整数视差 ${separation} · ${endText(info.left)}；${endText(info.right)}`;
  let verdict;
  if (info.status === 'occluded') {
    const blockers = [];
    if (info.occlusion.leftBlocker) {
      const b = info.occlusion.leftBlocker;
      blockers.push(`左眼同位 @原列 ${b.position} 被源点 ${b.source}（深度 ${b.depth.toFixed(3)}）的更近表面挡住`);
    }
    if (info.occlusion.rightBlocker) {
      const b = info.occlusion.rightBlocker;
      blockers.push(`右眼同位 @原列 ${b.position} 被源点 ${b.source}（深度 ${b.depth.toFixed(3)}）的更近表面挡住`);
    }
    verdict = `${blockers.join('；')}，该来源不成对；遮挡来源即使最终不出对也照样遮挡。`;
  } else if (info.status === 'seam') {
    const ends = [info.left.inSeam ? '左端' : null, info.right.inSeam ? '右端' : null].filter(Boolean).join('、');
    verdict = `${ends}落入纯白缝带，该印点不印，不能出对。`;
  } else if (info.status === 'split') {
    verdict = `两端印点均不在缝带内，却分属两片（左属片 ${info.left.pieceId + 1}、右属片 ${info.right.pieceId + 1}），粘后才能合上，校样阶段不能成对。`;
  } else {
    verdict = `双眼均看得见，两端不在缝内且同属片 ${info.left.pieceId + 1}，正常出对；等色链按链内最小原图横坐标 ${info.color.chainRoot} 配色，本点 rgb(${info.color.r},${info.color.g},${info.color.b})。`;
  }
  return `${head}；${verdict}`;
}
