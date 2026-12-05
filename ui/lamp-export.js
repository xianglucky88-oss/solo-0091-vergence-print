/**
 * 导出灯罩送印 PNG：始终使用制版结果的原尺寸像素（锚点旋转后的整圈排布，
 * 缝带列纯白），不包含预览叠加的范围条与标注。
 */
export function exportLampPlate(plate, notify) {
  const canvas = document.createElement('canvas');
  canvas.width = plate.width;
  canvas.height = plate.height;
  const context = canvas.getContext('2d');
  context.putImageData(new ImageData(plate.pixels, plate.width, plate.height), 0, 0);
  canvas.toBlob(blob => {
    if (!blob) {
      notify('无法生成灯罩 PNG');
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'lampshade-plate.png';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
