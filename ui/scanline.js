export function drawScanline(canvas, links, center) {
  canvas.width = links.length;
  canvas.height = 44;
  const context = canvas.getContext('2d');
  const fills = { linked: '#90ccab', occluded: '#eab471', outside: '#586575' };
  for (const link of links) {
    context.fillStyle = fills[link.state];
    context.fillRect(link.center, 22 - link.depth * 18, 1, 22 + link.depth * 18);
  }
  context.fillStyle = 'white';
  context.fillRect(center, 0, 2, 44);
}
