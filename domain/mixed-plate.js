export const DIRECTIONS = Object.freeze({
  horizontal: 'horizontal',
  diagonal: 'diagonal',
});

const has = Object.hasOwn.bind(Object);

// 横向沿用中心投影，奇数视差的额外一格分给右眼；斜向按每步右 2 上 1 折算。
export function mixedProject(x, y, depth, geometry, direction) {
  const rounded = Math.round(geometry.period * (1 - depth * geometry.relief));
  const half = Math.floor(rounded / 2);
  if (direction === DIRECTIONS.horizontal) {
    const extraRight = rounded % 2;
    return {
      separation: rounded + extraRight,
      left: { x: x - half, y },
      right: { x: x + half + extraRight, y },
    };
  }
  const verticalStep = Math.floor(rounded / 2);
  const diagonalLeftOffset = rounded + (rounded % 2 ? 1 : 0);
  return {
    separation: diagonalLeftOffset + rounded,
    left: { x: x - diagonalLeftOffset, y: y + verticalStep },
    right: { x: x + rounded, y: y - verticalStep },
  };
}

export function validatePlateInput(map, options, markers, pins, palettes) {
  if (!Array.isArray(markers)) throw new Error('混合方向标记须以数组提交');
  const seenMarkers = new Set();
  for (const [index, marker] of markers.entries()) {
    if (!marker || !Number.isInteger(marker.x) || !Number.isInteger(marker.y) || !has(DIRECTIONS, marker.direction)) {
      throw new Error(`第 ${index + 1} 个混合方向标记缺少有效坐标或方向`);
    }
    if (marker.x < 0 || marker.x >= map.width || marker.y < 0 || marker.y >= map.height) {
      throw new Error(`第 ${index + 1} 个混合方向标记超出深度图`);
    }
    if (!Number.isInteger(marker.weight) || marker.weight < 1) {
      throw new Error('混合方向标记保护权重须为正整数');
    }
    const key = `${marker.x},${marker.y},${marker.direction}`;
    if (seenMarkers.has(key)) throw new Error('同一坐标和方向的混合标记不得重复提交');
    seenMarkers.add(key);
  }

  const seenPins = new Set();
  const pinColors = new Set();
  if (!Array.isArray(pins) || pins.length !== 2) throw new Error('混合制版须在原画幅钉住两个印点');
  for (const [index, pin] of pins.entries()) {
    if (!pin || !Number.isInteger(pin.x) || !Number.isInteger(pin.y)) {
      throw new Error(`第 ${index + 1} 个钉点坐标无效`);
    }
    if (pin.x < 0 || pin.x >= map.width || pin.y < 0 || pin.y >= map.height) {
      throw new Error(`第 ${index + 1} 个钉点超出原画幅`);
    }
    const key = `${pin.x},${pin.y}`;
    if (seenPins.has(key)) throw new Error('两个钉点必须位于不同原坐标');
    seenPins.add(key);
    if (!Array.isArray(pin.color) || pin.color.length !== 3 || pin.color.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) {
      throw new Error('钉点须指定有效的 RGB 实际色值');
    }
    const colorKey = pin.color.join(',');
    if (!Object.values(palettes[options.palette]).some(value => value.join(',') === colorKey)) {
      throw new Error('钉点色值必须来自当前调色板');
    }
    pinColors.add(colorKey);
  }
  if (pinColors.size !== 2) throw new Error('两个钉点须分别指定调色板中的不同实际色值');
}
