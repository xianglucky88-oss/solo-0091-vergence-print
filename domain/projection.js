export function project(center, separation) {
  const left = center - Math.floor(separation / 2);
  return { left, right: left + separation };
}
