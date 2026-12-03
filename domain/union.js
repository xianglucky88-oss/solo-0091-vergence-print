export function pixelGroups(width) {
  const parent = Int32Array.from({ length: width }, (_, i) => i);
  function root(index) {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  }
  return {
    root,
    join(left, right) {
      const a = root(left);
      const b = root(right);
      parent[Math.max(a, b)] = Math.min(a, b);
    },
  };
}
