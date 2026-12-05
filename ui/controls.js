export function readOptions(form) {
  const values = form.elements;
  return {
    period: values.period.valueAsNumber,
    relief: values.relief.valueAsNumber / 100,
    seed: values.seed.valueAsNumber,
    palette: values.palette.value,
    fineRows: values.fineRows.value,
    depthSplit: values.depthSplit.valueAsNumber,
    minColorDistance: values.minColorDistance.valueAsNumber,
    foregroundInks: values.foregroundInks.value,
    backgroundInks: values.backgroundInks.value,
  };
}
export function limitPeriod(form, width) {
  form.elements.period.max = Math.min(240, width - 1);
  form.elements.period.value = Math.min(form.elements.period.valueAsNumber || 76, Number(form.elements.period.max));
}
