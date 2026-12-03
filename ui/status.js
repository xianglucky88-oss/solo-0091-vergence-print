export function showTotals(element, totals) {
  element.textContent = `${totals.linked.toLocaleString()} 对有效 · ${totals.occluded.toLocaleString()} 点遮挡 · ${totals.outside.toLocaleString()} 点越界`;
}
