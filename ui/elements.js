export const elements = Object.fromEntries([
  'print', 'depth', 'totals', 'ruler', 'row', 'column', 'scanline', 'probe', 'form', 'file',
  'download', 'demo', 'error', 'paper', 'plate', 'chainCount', 'chainPicker', 'chainsAll',
  'chainsNone', 'regionForm', 'regionList', 'regionAdd', 'regionMin', 'regionMax', 'regionX0',
  'regionY0', 'regionX1', 'regionY1', 'calibForm', 'calibStart', 'calibPoints', 'calibApply',
  'relaxCalib', 'reinkReport',
].map(id => [id, document.getElementById(id)]));
