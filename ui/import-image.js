import { fromRgba } from '../domain/depth-import.js';
import { validateSize } from '../domain/dimensions.js';
export async function loadDepth(file) {
  const bitmap = await createImageBitmap(file);
  try {
    validateSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    return fromRgba(canvas.width, canvas.height, context.getImageData(0, 0, canvas.width, canvas.height).data);
  } finally {
    bitmap.close();
  }
}
