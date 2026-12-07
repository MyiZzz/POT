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
  const minProduct = options.minProduct;
  const minLogProduct = minProduct !== undefined && minProduct > 0 ? Math.log(minProduct) : undefined;
  const collectionCap = minLogProduct !== undefined ? Math.max(maxCycles * 4, 1000) : maxCycles;
  const seen = new Set<string>();
  const collected: { edges: ExchangeRateEdge[]; logProduct: number }[] = [];

  // O(1) lookup for the closing leg (u -> start) and per-node best outgoing log rate for pruning.
  const directEdgeByPair = new Map<string, Map<string, ExchangeRateEdge>>();
  const maxOutLogByNode = new Map<string, number>();
  let globalMaxLogRate = -Infinity;
  for (const [fromId, outgoing] of graph.adjacency) {
    let byTo = directEdgeByPair.get(fromId);
    if (!byTo) {
      byTo = new Map();
      directEdgeByPair.set(fromId, byTo);
    }
    let bestLog = -Infinity;
    for (const edge of outgoing) {
      const logRate = Math.log(edge.rate);
      if (logRate > bestLog) {
        bestLog = logRate;
      }
      if (logRate > globalMaxLogRate) {
        globalMaxLogRate = logRate;
      }
      const existing = byTo.get(edge.toAssetId);
      if (!existing || edge.rate > existing.rate) {
        byTo.set(edge.toAssetId, edge);
      }
    }
    maxOutLogByNode.set(fromId, bestLog);
  }

  // Tightest possible k-step log-product upper bound to any node, computed in O(E * length).
  // Actually for closing into start, we also check direct closing edge in O(1) at remaining === 1.
  const path: ExchangeRateEdge[] = [];
  const visitedFromNodes = new Set<string>();

  function walk(startFromId: string, remaining: number, logProduct: number): void {
    if (collected.length >= collectionCap) {
      return;
    }
    const last = path[path.length - 1];
    if (remaining === 1) {
      const closing = directEdgeByPair.get(last.toAssetId)?.get(startFromId);
      if (!closing || visitedFromNodes.has(closing.fromAssetId)) {
        return;
      }
      const totalLog = logProduct + Math.log(closing.rate);
      if (minLogProduct !== undefined && totalLog < minLogProduct) {
        return;
      }
      const candidate = [...path, closing];
      if (!isSimpleCycle(candidate, options.length)) {
        return;
      }
      const key = cycleKey(candidate);
      if (!seen.has(key)) {
        seen.add(key);
        collected.push({ edges: candidate, logProduct: totalLog });
      }
      return;
    }

    if (minLogProduct !== undefined && Number.isFinite(globalMaxLogRate)) {
      const nextBest = maxOutLogByNode.get(last.toAssetId);
      if (nextBest === undefined) {
        return;
      }
      if (logProduct + nextBest + (remaining - 1) * globalMaxLogRate < minLogProduct) {
        return;
      }
    }

    const outgoing = graph.adjacency.get(last.toAssetId);
    if (!outgoing) {
      return;
    }
    for (const next of outgoing) {
      if (next.toAssetId === startFromId || visitedFromNodes.has(next.toAssetId) || visitedFromNodes.has(next.fromAssetId)) {
        continue;
      }
      path.push(next);
      visitedFromNodes.add(next.fromAssetId);
      walk(startFromId, remaining - 1, logProduct + Math.log(next.rate));
      visitedFromNodes.delete(next.fromAssetId);
      path.pop();
    }
  }

  if (options.length < 2) {
    return [];
  }

  for (const seed of graph.edges.slice(0, seedLimit)) {
    if (collected.length >= collectionCap) {
      break;
    }
    path.length = 0;
    visitedFromNodes.clear();
    path.push(seed);
    visitedFromNodes.add(seed.fromAssetId);
    walk(seed.fromAssetId, options.length - 1, Math.log(seed.rate));
  }

  if (minLogProduct !== undefined) {
    collected.sort((a, b) => b.logProduct - a.logProduct);
  }

  return collected.slice(0, maxCycles).map((entry) => entry.edges);
}
