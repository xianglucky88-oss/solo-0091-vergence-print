function minimumCut(vertexCount, edges, source, sink) {
  const graph = Array.from({ length: vertexCount }, () => []);
  const addArc = (from, to, capacity) => {
    graph[from].push({ to, capacity, reverse: graph[to].length });
    graph[to].push({ to: from, capacity: 0n, reverse: graph[from].length - 1 });
  };
  edges.forEach(edge => {
    addArc(edge.from, edge.to, edge.capacity);
    addArc(edge.to, edge.from, edge.capacity);
  });

  while (true) {
    const level = new Int32Array(vertexCount).fill(-1);
    level[source] = 0;
    const queue = [source];
    for (let head = 0; head < queue.length; head += 1) {
      const from = queue[head];
      for (const arc of graph[from]) {
        if (arc.capacity > 0n && level[arc.to] === -1) {
          level[arc.to] = level[from] + 1;
          queue.push(arc.to);
        }
      }
    }
    if (level[sink] === -1) break;
    const next = new Int32Array(vertexCount);

    const send = (from, pushed) => {
      if (from === sink) return pushed;
      for (let index = next[from]; index < graph[from].length; index += 1) {
        next[from] = index;
        const arc = graph[from][index];
        if (arc.capacity <= 0n || level[arc.to] !== level[from] + 1) continue;
        const sent = send(arc.to, pushed < arc.capacity ? pushed : arc.capacity);
        if (sent > 0n) {
          arc.capacity -= sent;
          graph[arc.to][arc.reverse].capacity += sent;
          return sent;
        }
      }
      return 0n;
    };

    while (true) {
      const sent = send(source, 1n << 256n);
      if (sent === 0n) break;
    }
  }

  const reachable = new Uint8Array(vertexCount);
  reachable[source] = 1;
  const queue = [source];
  for (let head = 0; head < queue.length; head += 1) {
    for (const arc of graph[queue[head]]) {
      if (arc.capacity > 0n && !reachable[arc.to]) {
        reachable[arc.to] = 1;
        queue.push(arc.to);
      }
    }
  }

  return edges.map((edge, index) => reachable[edge.from] !== reachable[edge.to]);
}

export function resolveMixedConflicts(requests, pins, width) {
  const vertices = new Map();
  const vertexOf = index => {
    if (!vertices.has(index)) vertices.set(index, vertices.size);
    return vertices.get(index);
  };
  for (const pin of pins) vertexOf(pin.y * width + pin.x);
  const visible = requests.filter(request => request.state === 'visible');
  for (const request of visible) {
    vertexOf(request.leftIndex);
    vertexOf(request.rightIndex);
  }
  const source = vertexOf(pins[0].y * width + pins[0].x);
  const sink = vertexOf(pins[1].y * width + pins[1].x);
  const edges = visible.map(request => ({
    from: vertexOf(request.leftIndex),
    to: vertexOf(request.rightIndex),
    capacity: (BigInt(request.weight) << BigInt(requests.length)) + (1n << BigInt(requests.length - 1 - request.order)),
  }));
  const cut = minimumCut(vertices.size, edges, source, sink);
  return visible.map((request, index) => ({ ...request, state: cut[index] ? 'conflict' : 'retained' }));
}
