const coarseLabels = { linked: '双眼均可见', occluded: '单眼或双眼遮挡', outside: '像素对越界' };
const fineStateLabels = {
  printed: '已写进成片的等色点对',
  occluded: '实际不可见（遮挡）',
  outside: '实际不可见（图外）',
  visible: '可见但没被保留',
};
const classLabels = { foreground: '前景', background: '背景' };

export function showProbe(output, record, row) {
  if (record.mode === 'fine') {
    const state = record.retained ? 'printed' : record.state;
    const classText = classLabels[record.class] ?? '';
    const pair = record.state === 'outside'
      ? `投影中心 左 ${record.eyeCenterLeft.toFixed(2)} / 右 ${record.eyeCenterRight.toFixed(2)}`
      : `整点 左 ${record.left} / 右 ${record.right} · 覆盖 ${record.coverage.toFixed(3)}`;
    output.textContent = `第 ${row} 行精细制版 · 源条带 ${record.center} · ${classText}深度 ${record.depth.toFixed(3)} · 未舍入间距 ${record.separation.toFixed(3)}px · ${pair} · ${fineStateLabels[state]}`;
    return;
  }
  const labels = coarseLabels;
  output.textContent = `第 ${row} 行，深度点 ${record.center} · 深度 ${record.depth.toFixed(3)} · 左 ${record.left} / 右 ${record.right} · 间距 ${record.right - record.left}px · ${labels[record.state]}`;
}
