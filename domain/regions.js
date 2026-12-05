export function parseRegions(regions, width, height) {
  if (regions === undefined) return [];
  if (!Array.isArray(regions)) throw new Error('分区须为列表');
  return regions.map((region, index) => {
    if (!region || typeof region !== 'object') throw new Error(`分区 ${index} 须为对象`);
    const { x0, y0, x1, y1, min, max } = region;
    for (const value of [x0, y0, x1, y1, min, max]) {
      if (!Number.isInteger(value)) throw new Error(`分区 ${index} 须使用整数坐标与点数`);
    }
    if (x0 < 0 || y0 < 0 || x1 >= width || y1 >= height || x0 > x1 || y0 > y1) throw new Error(`分区 ${index} 超出图幅`);
    if (min < 0 || max < min) throw new Error(`分区 ${index} 点数上下限无效`);
    return { index, x0, y0, x1, y1, min, max };
  });
}

export function regionCellCount(region) {
  return (region.x1 - region.x0 + 1) * (region.y1 - region.y0 + 1);
}

export function countRegionBlack(region, paper, width) {
  let black = 0;
  for (let y = region.y0; y <= region.y1; y += 1) {
    for (let x = region.x0; x <= region.x1; x += 1) black += paper[y * width + x];
  }
  return black;
}

export function regionCells(region, width) {
  const cells = [];
  for (let y = region.y0; y <= region.y1; y += 1) {
    for (let x = region.x0; x <= region.x1; x += 1) cells.push(y * width + x);
  }
  return cells;
}
