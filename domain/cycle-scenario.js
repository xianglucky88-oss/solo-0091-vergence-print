// 题目给定的三张 64×1 验收深度图与 A/B 编号轨迹。
// 坐标从零算，未列出的像素全透明；间距 12、深度幅度 1/4、种子 193。
// variant:
//   'occluder'   —— 第三帧 x=23 为有效的深度一（无编号），A 右眼被遮，整圈 3 次变化
//   'transparent' —— 第三帧 x=23 也改为全透明，第二帧三点回到 20，整圈 4 次变化
export const ACCEPTANCE_WIDTH = 64;
export const ACCEPTANCE_HEIGHT = 1;

export const acceptanceOptions = Object.freeze({ period: 12, relief: 0.25, seed: 193 });

export function transparentRgba(width = ACCEPTANCE_WIDTH, height = ACCEPTANCE_HEIGHT) {
  return new Uint8ClampedArray(width * height * 4); // 全 0：RGB 0 且 alpha 0
}

// 放一个不透明灰度像素；depth=0 -> RGB 0，depth=1 -> RGB 255。
export function putOpaqueDepth(rgba, x, depth, width = ACCEPTANCE_WIDTH) {
  const shade = Math.round(255 * depth);
  const i = x * 4;
  rgba[i] = shade;
  rgba[i + 1] = shade;
  rgba[i + 2] = shade;
  rgba[i + 3] = 255;
  return rgba;
}

// 放一个 RGB 为白但全透明的像素（RGB 必须被忽略，按缺测处理）。
export function putWhiteTransparent(rgba, x, width = ACCEPTANCE_WIDTH) {
  const i = x * 4;
  rgba[i] = 255;
  rgba[i + 1] = 255;
  rgba[i + 2] = 255;
  rgba[i + 3] = 0;
  return rgba;
}

export function acceptanceRgbaFrames(variant = 'occluder') {
  const frames = [];

  // 第一帧：A@22 深度 0，B@46 深度 0。
  const first = transparentRgba();
  putOpaqueDepth(first, 22, 0);
  putOpaqueDepth(first, 46, 0);
  frames.push({ width: ACCEPTANCE_WIDTH, height: ACCEPTANCE_HEIGHT, rgba: first });

  // 第二帧：A@22、B@34；x=23 是白底全透明像素。
  const second = transparentRgba();
  putOpaqueDepth(second, 22, 0);
  putOpaqueDepth(second, 34, 0);
  putWhiteTransparent(second, 23);
  frames.push({ width: ACCEPTANCE_WIDTH, height: ACCEPTANCE_HEIGHT, rgba: second });

  // 第三帧：A、B 回到 22、46；x=23 视变体为有效深度一或全透明。
  const third = transparentRgba();
  putOpaqueDepth(third, 22, 0);
  putOpaqueDepth(third, 46, 0);
  if (variant === 'occluder') putOpaqueDepth(third, 23, 1);
  else putWhiteTransparent(third, 23);
  frames.push({ width: ACCEPTANCE_WIDTH, height: ACCEPTANCE_HEIGHT, rgba: third });

  return frames;
}

// 编号 1=A、2=B；逐帧标出各自移到的源像素。
export function acceptanceMarkers() {
  return [
    {
      label: 'A',
      tracks: [
        { x: 22, y: 0 },
        { x: 22, y: 0 },
        { x: 22, y: 0 },
      ],
    },
    {
      label: 'B',
      tracks: [
        { x: 46, y: 0 },
        { x: 34, y: 0 },
        { x: 46, y: 0 },
      ],
    },
  ];
}

export const acceptanceExpectations = {
  occluder: { middlePoints: [16, 28, 40], middleColor: 240, middleX52: 20, lastALeft16: 20, totalChanges: 3 },
  transparent: { middlePoints: [16, 28, 40], middleColor: 20, middleX52: 20, lastALeft16: 20, totalChanges: 4 },
};
