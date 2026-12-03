export const defaults = Object.freeze({ period: 76, relief: 0.28, seed: 193, palette: 'ink' });
export function geometry(width, options) {
  const { period, relief } = options;
  if (!Number.isInteger(period) || period < 12 || period >= width || !Number.isFinite(relief) || relief < 0 || relief > 0.48) {
    throw new RangeError('参考间距须小于图宽，深度幅度须介于 0% 至 48%');
  }
  return { period, relief };
}
