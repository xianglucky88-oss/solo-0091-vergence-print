export function validateSize(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || width > 1024 || height < 1 || height > 768) {
    throw new RangeError('深度图须为 64–1024 像素宽、1–768 像素高');
  }
}
