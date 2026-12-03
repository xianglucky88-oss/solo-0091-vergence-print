import { disparity } from './disparity.js';
import { project } from './projection.js';
import { eyeOwners } from './visibility.js';
export function scanLinks(depths, geometry) {
  const candidates = Array.from(depths, (depth, center) => ({ center, depth, ...project(center, disparity(depth, geometry)) }));
  const left = eyeOwners(depths.length, candidates, 'left');
  const right = eyeOwners(depths.length, candidates, 'right');
  return candidates.map(candidate => {
    const outside = candidate.left < 0 || candidate.right >= depths.length;
    const hiddenLeft = left[candidate.left] !== candidate.center;
    const hiddenRight = right[candidate.right] !== candidate.center;
    return { ...candidate, state: outside ? 'outside' : hiddenLeft || hiddenRight ? 'occluded' : 'linked', hiddenLeft, hiddenRight };
  });
}
