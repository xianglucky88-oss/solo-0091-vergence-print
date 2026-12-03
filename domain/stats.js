export function counts(links, totals = { linked: 0, occluded: 0, outside: 0 }) {
  for (const link of links) totals[link.state] += 1;
  return totals;
}
