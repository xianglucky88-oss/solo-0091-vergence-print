const labels = { linked: '双眼均可见', occluded: '单眼或双眼遮挡', outside: '像素对越界' };
export function showProbe(output, link, row) {
  output.textContent = `第 ${row} 行，深度点 ${link.center} · 深度 ${link.depth.toFixed(3)} · 左 ${link.left} / 右 ${link.right} · 间距 ${link.right - link.left}px · ${labels[link.state]}`;
}
