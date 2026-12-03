export function eyeOwners(width, candidates, eye) {
  const owners = new Int32Array(width).fill(-1);
  for (const candidate of candidates) {
    const position = candidate[eye];
    if (position < 0 || position >= width) continue;
    const previous = owners[position];
    const nearest = candidates[previous];
    if (!nearest || candidate.depth > nearest.depth) owners[position] = candidate.center;
  }
  return owners;
}
