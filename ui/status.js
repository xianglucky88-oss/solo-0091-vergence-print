export function showTotals(element, output) {
  const { totals } = output;
  element.textContent = `${totals.linked.toLocaleString()} 对有效 · ${totals.occluded.toLocaleString()} 点遮挡 · ${totals.outside.toLocaleString()} 点越界`;
}

export function showFineTotals(element, fineTotals, fineRows) {
  element.textContent = `精细制版 ${fineRows.length} 行 · 写入 ${fineTotals.printed.toLocaleString()} 对 · 可见未保留 ${fineTotals.visibleDropped.toLocaleString()} · 实际不可见 ${(fineTotals.occluded + fineTotals.outside).toLocaleString()} · 前景覆盖 ${fineTotals.foregroundCoverage.toFixed(1)} · 背景覆盖 ${fineTotals.backgroundCoverage.toFixed(1)}`;
}
