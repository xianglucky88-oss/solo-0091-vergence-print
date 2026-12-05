const coarseFills = { linked: '#90ccab', occluded: '#eab471', outside: '#586575' };
const fineFills = { printed: '#90ccab', visible: '#7fa6d6', occluded: '#eab471', outside: '#586575' };

export function drawScanline(canvas, records, center) {
  canvas.width = records.length;
  canvas.height = 44;
  const context = canvas.getContext('2d');
  const fine = records.length > 0 && records[0].mode === 'fine';
  for (const record of records) {
    let fill;
    if (fine) fill = fineFills[record.retained ? 'printed' : record.state];
    else fill = coarseFills[record.state];
    context.fillStyle = fill;
    context.fillRect(record.center, 22 - record.depth * 18, 1, 22 + record.depth * 18);
  }
  context.fillStyle = 'white';
  context.fillRect(center, 0, 2, 44);
}
