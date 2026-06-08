import type { ExchangeRateEdge } from "@/lib/types";
import type { CycleSearchOptions, ExchangeGraph } from "@/lib/strategies/graph/graphTypes";

function rotate<T>(items: T[], index: number): T[] {
  return [...items.slice(index), ...items.slice(0, index)];
}

export function cycleKey(edges: ExchangeRateEdge[]): string {
  const nodes = edges.map((edge) => edge.fromAssetId);
  const rotations = nodes.map((_, index) => rotate(nodes, index).join(">"));
  return rotations.sort()[0];
}

export function isSimpleCycle(edges: ExchangeRateEdge[], length = edges.length): boolean {
  if (edges.length !== length || edges.length === 0) {
    return false;
  }
  const fromNodes = edges.map((edge) => edge.fromAssetId);
  if (new Set(fromNodes).size !== edges.length) {
    return false;
  }
  for (let index = 0; index < edges.length; index += 1) {
    const next = edges[(index + 1) % edges.length];
    if (edges[index].toAssetId !== next.fromAssetId) {
      return false;
    }
  }
  return true;
}

export function findSimpleCycles(graph: ExchangeGraph, options: CycleSearchOptions): ExchangeRateEdge[][] {
  const seedLimit = options.seedLimit ?? graph.edges.length;
  const maxCycles = options.maxCycles ?? 250;
  const seen = new Set<string>();
  const cycles: ExchangeRateEdge[][] = [];

  function walk(start: ExchangeRateEdge, path: ExchangeRateEdge[], visitedFromNodes: Set<string>): void {
    if (cycles.length >= maxCycles) {
      return;
    }
    const last = path[path.length - 1];
    const remaining = options.length - path.length;
    if (remaining === 0) {
      if (last.toAssetId === start.fromAssetId && isSimpleCycle(path, options.length)) {
        const key = cycleKey(path);
        if (!seen.has(key)) {
          seen.add(key);
          cycles.push(path);
        }
      }
      return;
    }

    for (const next of graph.adjacency.get(last.toAssetId) ?? []) {
      const closesCycle = next.toAssetId === start.fromAssetId;
      if (remaining === 1) {
        if (!closesCycle) {
          continue;
        }
      } else if (closesCycle || visitedFromNodes.has(next.toAssetId)) {
        continue;
      }
      if (visitedFromNodes.has(next.fromAssetId)) {
        continue;
      }
      walk(start, [...path, next], new Set([...visitedFromNodes, next.fromAssetId]));
    }
  }

  for (const seed of graph.edges.slice(0, seedLimit)) {
    walk(seed, [seed], new Set([seed.fromAssetId]));
  }

  return cycles;
}
