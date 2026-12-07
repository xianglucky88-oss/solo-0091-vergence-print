// 用循环求解出的干净成图（不含任何核对高亮）导出当前帧 PNG。
export function downloadCycleFramePng(frame, frameIndex, notify) {
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const context = canvas.getContext('2d');
  context.putImageData(new ImageData(frame.pixels, frame.width, frame.height), 0, 0);
  canvas.toBlob(blob => {
    if (!blob) {
      if (notify) notify('无法生成 PNG');
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `rongdian-cycle-frame-${String(frameIndex + 1).padStart(2, '0')}.png`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
