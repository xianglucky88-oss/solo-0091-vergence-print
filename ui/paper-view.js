import { draw } from './canvas-view.js';

const PAPER = [237, 242, 235, 255];
const INK = [26, 30, 34, 255];
const SPREAD = [216, 166, 120, 255];

export function paperPixels(plate, paper, width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let cell = 0; cell < width * height; cell += 1) {
    const at = cell * 4;
    if (plate[cell]) pixels.set(INK, at);
    else if (paper[cell]) pixels.set(SPREAD, at);
    else pixels.set(PAPER, at);
  }
  return pixels;
}

export function platePixels(plate, width, height) {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let cell = 0; cell < width * height; cell += 1) {
    pixels.set(plate[cell] ? INK : PAPER, cell * 4);
  }
  return pixels;
}

export function showPaper(elements, result, width, height) {
  for (const canvas of [elements.paper, elements.plate]) {
    canvas.width = width;
    canvas.height = height;
  }
  if (!result || !result.feasible) return;
  draw(elements.paper, paperPixels(result.plate, result.paper, width, height), width, height);
  draw(elements.plate, platePixels(result.plate, width, height), width, height);
}
