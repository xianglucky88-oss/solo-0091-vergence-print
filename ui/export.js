export function exportPng(canvas, notify) {
  canvas.toBlob(blob => {
    if (!blob) return notify('无法生成 PNG');
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'vergence-print.png';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
