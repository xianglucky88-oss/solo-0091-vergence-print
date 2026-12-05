const NEIGHBOUR_OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function spreadInk(plate, width, height) {
  if (plate.length !== width * height) throw new Error('落墨版须匹配画幅');
  const paper = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const cell = y * width + x;
      if (!plate[cell]) continue;
      paper[cell] = 1;
      for (const [dx, dy] of NEIGHBOUR_OFFSETS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        paper[ny * width + nx] = 1;
      }
    }
  }
  return paper;
}

export function inkPositions(plate, width, height) {
  const positions = [];
  for (let cell = 0; cell < width * height; cell += 1) {
    if (plate[cell]) positions.push({ x: cell % width, y: Math.floor(cell / width) });
  }
  return positions;
}

export function inkFootprint(cells, width, height) {
  const seen = new Set();
  for (const cell of cells) {
    const x = cell % width;
    const y = Math.floor(cell / width);
    seen.add(cell);
    for (const [dx, dy] of NEIGHBOUR_OFFSETS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      seen.add(ny * width + nx);
    }
  }
  return [...seen];
}
