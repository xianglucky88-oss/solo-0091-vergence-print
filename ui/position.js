export function positionAt(event, canvas) {
  const box = canvas.getBoundingClientRect();
  return {
    row: Math.max(0, Math.min(canvas.height - 1, Math.floor((event.clientY - box.top) / box.height * canvas.height))),
    center: Math.max(0, Math.min(canvas.width - 1, Math.floor((event.clientX - box.left) / box.width * canvas.width))),
  };
}
