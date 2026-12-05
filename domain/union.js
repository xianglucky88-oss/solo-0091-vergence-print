export function pixelGroups(size) {
  const parent = Int32Array.from({ length: size }, (_, i) => i);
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
