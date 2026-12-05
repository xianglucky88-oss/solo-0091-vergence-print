const MAX_CHAINS = 300;

export function paintChains(elements, chains, state) {
  if (!chains) {
    elements.chainPicker.replaceChildren();
    elements.chainCount.textContent = '';
    return;
  }
  const inkCount = chains.chainInk.reduce((total, ink) => total + ink, 0);
  elements.chainCount.textContent = `共 ${chains.chainCells.length} 条等色链 · 原图墨 ${inkCount} 条、白 ${chains.chainCells.length - inkCount} 条 · 已选 ${state.chosen.size} 条`;
  const ordered = chains.chainCells.map((cells, id) => ({ id, first: cells[0], size: cells.length, ink: chains.chainInk[id] }))
    .sort((a, b) => a.first - b.first);
  const nodes = ordered.slice(0, MAX_CHAINS).map(item => {
    const label = document.createElement('label');
    label.className = `chain ${item.ink ? 'ink' : 'white'}${state.chosen.has(item.id) ? ' on' : ''}`;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = state.chosen.has(item.id);
    box.dataset.chain = String(item.id);
    box.dataset.marker = String(item.id);
    const text = document.createElement('span');
    text.textContent = `#${item.id} 行${Math.floor(item.first / chains.width)}/列${item.first % chains.width} · ${item.size} 点 · ${item.ink ? '墨' : '白'}`;
    label.append(box, text);
    label.dataset.marker = String(item.id);
    return label;
  });
  if (ordered.length > MAX_CHAINS) {
    const note = document.createElement('p');
    note.className = 'hint';
    note.textContent = `画面共 ${ordered.length} 条链，列表仅显示按读序前 ${MAX_CHAINS} 条；“全选/全不选”控制其余链。`;
    nodes.push(note);
  }
  elements.chainPicker.replaceChildren(...nodes);
}

export function paintRegions(elements, state) {
  if (!state.regions.length) {
    elements.regionList.textContent = '尚未填写分区上下限。';
    return;
  }
  const items = state.regions.map((region, index) => {
    const line = document.createElement('div');
    line.className = 'region-row';
    const text = document.createElement('span');
    text.textContent = `分区 ${index}：列 ${region.x0}–${region.x1}、行 ${region.y0}–${region.y1}，要求 ${region.min}–${region.max} 个黑点`;
    const disable = document.createElement('input');
    disable.type = 'checkbox';
    disable.dataset.disableRegion = String(index);
    disable.checked = state.disabledRegion === index;
    const disableLabel = document.createElement('label');
    disableLabel.className = 'region-disable';
    disableLabel.append(disable, document.createTextNode('停用本项'));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '删除';
    remove.dataset.region = String(index);
    line.append(text, disableLabel, remove);
    return line;
  });
  elements.regionList.replaceChildren(...items);
}

export function refreshChainMarkers(elements, result) {
  if (!result || !result.feasible) return;
  const changed = new Set(result.changedChains);
  for (const label of elements.chainPicker.querySelectorAll('label[data-marker]')) {
    const id = Number(label.dataset.marker);
    label.classList.toggle('changed', changed.has(id));
  }
}

export function showReport(elements, result) {
  if (!result) {
    elements.reinkReport.textContent = '尚无结果。';
    return;
  }
  if (!result.feasible) {
    const lines = [result.message];
    if (result.reasons && result.reasons.length) lines.push(...result.reasons.map(reason => `· ${reason}`));
    if (!result.complete) lines.push('提示：搜索未穷尽，可减少可选链或收窄分区范围后再核对。');
    lines.push('可用下方“停用”复选框逐项单独停用检验后重试。');
    elements.reinkReport.textContent = lines.join('\n');
    return;
  }
  const lines = [];
  if (result.complete) lines.push(`最优落墨版：改动 ${result.changes} 条等色链（已证明为最少）。`);
  else lines.push(`可行落墨版：改动 ${result.changes} 条等色链；搜索未穷尽，可能还有改动更少的版本。`);
  const skipped = [];
  if (result.disabledRegions && result.disabledRegions.length) skipped.push(`停用分区 ${result.disabledRegions.join('、')} 检验`);
  if (result.skippedAlternation) skipped.push('停用起色交替检验');
  if (skipped.length) lines.push(`注意：本次放宽了约束（${skipped.join('；')}）。`);
  for (const region of result.regionCounts || []) {
    const mark = region.disabled ? '（已停用）' : '';
    lines.push(`· 分区 ${region.index}${mark} 纸面黑点 ${region.black}，要求 ${region.min}–${region.max}`);
  }
  for (const point of result.calibration || []) {
    lines.push(`· 校准点 (${point.x}, ${point.y}) 期望${point.expected ? '黑' : '白'}，实际${point.actual ? '黑' : '白'}${point.ok ? '' : '（未检验）'}`);
  }
  lines.push('纸样显示扩散结果，落墨版只包含真正落墨的位置。');
  elements.reinkReport.textContent = lines.join('\n');
}
