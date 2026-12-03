export function depthPixels(map) {
  const pixels = new Uint8ClampedArray(map.data.length * 4);
  map.data.forEach((value, i) => {
    const shade = Math.round(255 * value);
    pixels.set([shade, shade, shade, 255], i * 4);
  });
  return pixels;
}
