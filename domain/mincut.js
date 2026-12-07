// Exact lexicographic binary optimization for the cyclic plate:
//   primary   : minimum marker-eye colour changes around the cycle
//   secondary : minimum print dots changed versus each frame reference draft
//   tertiary  : raster-lex preference for gray 20 (bit 0) at first difference
//
// The objective is a binary pairwise (disagreement) + unary (reference / lex)
// energy, hence submodular and solvable exactly by a minimum s-t cut.
// Capacities are scaled with BigInt so the three lexicographic levels are
// encoded into one integer cut cost.
export class BigIntDinic {
  constructor(nodeCount) {
    this.n = nodeCount;
    this.graph = Array.from({ length: nodeCount }, () => []);
  }

  addEdge(u, v, capacity) {
    const cap = BigInt(capacity);
    const forward = { to: v, rev: this.graph[v].length, cap };
    const backward = { to: u, rev: this.graph[u].length, cap: 0n };
    this.graph[u].push(forward);
    this.graph[v].push(backward);
  }

  addUndirected(u, v, capacity) {
    this.addEdge(u, v, capacity);
    this.addEdge(v, u, capacity);
  }

  bfs(source, sink) {
    this.level = new Int32Array(this.n).fill(-1);
    const queue = [source];
    this.level[source] = 0;
    for (let head = 0; head < queue.length; head += 1) {
      const v = queue[head];
      for (const arc of this.graph[v]) {
        if (arc.cap > 0n && this.level[arc.to] < 0) {
          this.level[arc.to] = this.level[v] + 1;
          queue.push(arc.to);
        }
      }
    }
    return this.level[sink] >= 0;
  }

  dfs(v, sink, pushed) {
    if (v === sink) return pushed;
    while (this.ptr[v] < this.graph[v].length) {
      const arc = this.graph[v][this.ptr[v]];
      if (arc.cap > 0n && this.level[arc.to] === this.level[v] + 1) {
        const sent = this.dfs(arc.to, sink, pushed < arc.cap ? pushed : arc.cap);
        if (sent > 0n) {
          arc.cap -= sent;
          this.graph[arc.to][arc.rev].cap += sent;
          return sent;
        }
      }
      this.ptr[v] += 1;
    }
    return 0n;
  }

  maxFlow(source, sink) {
    const INF = 1n << 1024n;
    let flow = 0n;
    while (this.bfs(source, sink)) {
      this.ptr = new Int32Array(this.n);
      for (;;) {
        const sent = this.dfs(source, sink, INF);
        if (sent === 0n) break;
        flow += sent;
      }
    }
    return flow;
  }

  reachable(source) {
    const seen = new Uint8Array(this.n);
    const stack = [source];
    seen[source] = 1;
    while (stack.length) {
      const v = stack.pop();
      for (const arc of this.graph[v]) {
        if (arc.cap > 0n && !seen[arc.to]) {
          seen[arc.to] = 1;
          stack.push(arc.to);
        }
      }
    }
    return seen;
  }
}
