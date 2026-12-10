import type { ExchangeRateEdge } from "@/lib/types";
import { legGoldCost, type GoldFeeScheduleConfig } from "@/lib/online/goldScheduler";

export type OnlineDirectedFxEdge = {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  fromCategory: string;
  toCategory: string;
  rate: number; // 1 unit of fromId -> rate units of toId
  volumeEx: number;
};

export type OnlineFxAnomaly = {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  observedRate: number;
  fittedRate: number;
  residualPct: number;
  volumeEx: number;
};

export type OnlineFxRouteOption = {
  path: string[];
  hops: number;
  outputUnits: number;
  impliedValueLossPct: number;
  totalGold: number;
  totalFrictionEx: number;
};

export type OnlineHuberFxResult = {
  anchorId: string;
  nodeCount: number;
  edgeCount: number;
  fairPricesEx: Record<string, number>;
  hubDeviationsPct: Record<string, number>;
  topAnomalies: OnlineFxAnomaly[];
  edges: OnlineDirectedFxEdge[];
  nodeCategories: Record<string, string>;
};

function weightedMedian(pairs: Array<[number, number]>): number {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const totalW = sorted.reduce((acc, p) => acc + p[1], 0);
  if (totalW <= 0) return sorted[Math.floor(sorted.length / 2)]?.[0] ?? 1;
  let acc = 0;
  for (const [val, w] of sorted) {
    acc += w;
    if (acc >= 0.5 * totalW) return val;
  }
  return sorted[sorted.length - 1]?.[0] ?? 1;
}

/**
 * Extract exact observed bilateral FX rates from MarketState.exchangeEdges.
 * Prefers realized bilateral volume ratio `toVolumeTraded / fromVolumeTraded` when present;
 * falls back to exact poe2scout anchor-corrected rate avoiding naive p1/p2 squared error bias.
 */
export function buildOnlineFxEdges(
  exchangeEdges: readonly ExchangeRateEdge[],
  minVolumeEx = 10,
): OnlineDirectedFxEdge[] {
  const pObs = new Map<string, Array<[number, number]>>();
  for (const e of exchangeEdges) {
    const vol = e.volumeEx ?? 0;
    if (!Number.isFinite(vol) || vol < minVolumeEx) continue;
    const a1 = e.fromAssetId.toLowerCase();
    const a2 = e.toAssetId.toLowerCase();
    if (e.fromPriceEx && Number.isFinite(e.fromPriceEx) && e.fromPriceEx > 0) {
      const list = pObs.get(a1) ?? [];
      list.push([e.fromPriceEx, vol]);
      pObs.set(a1, list);
    }
    if (e.toPriceEx && Number.isFinite(e.toPriceEx) && e.toPriceEx > 0) {
      const list = pObs.get(a2) ?? [];
      list.push([e.toPriceEx, vol]);
      pObs.set(a2, list);
    }
  }

  const globalEx = new Map<string, number>([["exalted", 1.0]]);
  for (const [aid, list] of pObs.entries()) {
    if (aid === "exalted") continue;
    globalEx.set(aid, weightedMedian(list));
  }

  const bestDirected = new Map<string, OnlineDirectedFxEdge>();
  for (const e of exchangeEdges) {
    const vol = e.volumeEx ?? 0;
    if (!Number.isFinite(vol) || vol < minVolumeEx) continue;
    const a1 = e.fromAssetId.toLowerCase();
    const a2 = e.toAssetId.toLowerCase();
    if (!a1 || !a2 || a1 === a2) continue;

    let fwdRate: number | null = null;
    if (
      e.fromVolumeTraded &&
      e.toVolumeTraded &&
      Number.isFinite(e.fromVolumeTraded) &&
      Number.isFinite(e.toVolumeTraded) &&
      e.fromVolumeTraded > 0 &&
      e.toVolumeTraded > 0
    ) {
      fwdRate = e.toVolumeTraded / e.fromVolumeTraded;
    } else if (a2 === "exalted" && e.fromPriceEx && e.fromPriceEx > 0) {
      fwdRate = e.fromPriceEx;
    } else if (a1 === "exalted" && e.toPriceEx && e.toPriceEx > 0) {
      fwdRate = 1.0 / e.toPriceEx;
    } else if (
      e.fromPriceEx &&
      e.toPriceEx &&
      e.fromPriceEx > 0 &&
      e.toPriceEx > 0 &&
      globalEx.has(a1) &&
      globalEx.has(a2)
    ) {
      const g1 = globalEx.get(a1)!;
      const g2 = globalEx.get(a2)!;
      fwdRate = Math.sqrt((e.fromPriceEx / g2) * (g1 / e.toPriceEx));
    } else if (Number.isFinite(e.rate) && e.rate > 0) {
      fwdRate = e.rate;
    }

    if (!fwdRate || !Number.isFinite(fwdRate) || fwdRate <= 0) continue;

    const fwdKey = `${a1}::${a2}`;
    const prevFwd = bestDirected.get(fwdKey);
    if (!prevFwd || vol > prevFwd.volumeEx) {
      bestDirected.set(fwdKey, {
        fromId: a1,
        toId: a2,
        fromName: e.fromAssetName || a1,
        toName: e.toAssetName || a2,
        fromCategory: e.fromCategory ?? "currency",
        toCategory: e.toCategory ?? "currency",
        rate: fwdRate,
        volumeEx: vol,
      });
    }

    const revKey = `${a2}::${a1}`;
    const prevRev = bestDirected.get(revKey);
    if (!prevRev || vol > prevRev.volumeEx) {
      bestDirected.set(revKey, {
        fromId: a2,
        toId: a1,
        fromName: e.toAssetName || a2,
        toName: e.fromAssetName || a1,
        fromCategory: e.toCategory ?? "currency",
        toCategory: e.fromCategory ?? "currency",
        rate: 1.0 / fwdRate,
        volumeEx: vol,
      });
    }
  }
  return Array.from(bestDirected.values());
}

/**
 * Solve weighted graph Laplacian normal equations (A^T W A + eps*I) x = A^T W y
 * via Jacobi-preconditioned Conjugate Gradient (exact to <1e-8 on 600-node FX graphs in ~2ms).
 */
function solveWeightedLaplacianPcg(
  nVars: number,
  edgeU: Int32Array,
  edgeV: Int32Array,
  edgeY: Float64Array,
  edgeW: Float64Array,
  xInit: Float64Array,
  maxIter = 250,
  tol = 1e-8,
): Float64Array {
  const nEdges = edgeW.length;
  const b = new Float64Array(nVars);
  const diag = new Float64Array(nVars);
  const reg = 1e-10;

  for (let i = 0; i < nVars; i += 1) diag[i] = reg;
  for (let e = 0; e < nEdges; e += 1) {
    const w = edgeW[e];
    const y = edgeY[e];
    const u = edgeU[e];
    const v = edgeV[e];
    if (u >= 0) {
      diag[u] += w;
      b[u] += w * y;
    }
    if (v >= 0) {
      diag[v] += w;
      b[v] -= w * y;
    }
  }

  const matvec = (vec: Float64Array, out: Float64Array) => {
    for (let i = 0; i < nVars; i += 1) out[i] = reg * vec[i];
    for (let e = 0; e < nEdges; e += 1) {
      const w = edgeW[e];
      const u = edgeU[e];
      const v = edgeV[e];
      const diff = (u >= 0 ? vec[u] : 0) - (v >= 0 ? vec[v] : 0);
      const wd = w * diff;
      if (u >= 0) out[u] += wd;
      if (v >= 0) out[v] -= wd;
    }
  };

  const x = new Float64Array(xInit);
  const Ax = new Float64Array(nVars);
  matvec(x, Ax);

  const r = new Float64Array(nVars);
  const z = new Float64Array(nVars);
  const p = new Float64Array(nVars);
  const Ap = new Float64Array(nVars);

  let rzOld = 0;
  let bNorm = 0;
  for (let i = 0; i < nVars; i += 1) {
    r[i] = b[i] - Ax[i];
    z[i] = r[i] / diag[i];
    p[i] = z[i];
    rzOld += r[i] * z[i];
    bNorm += b[i] * b[i];
  }
  const stopTolSq = Math.max(bNorm, 1e-12) * tol * tol;

  for (let iter = 0; iter < maxIter; iter += 1) {
    let rNormSq = 0;
    for (let i = 0; i < nVars; i += 1) rNormSq += r[i] * r[i];
    if (rNormSq <= stopTolSq || Math.abs(rzOld) < 1e-24) break;

    matvec(p, Ap);
    let pAp = 0;
    for (let i = 0; i < nVars; i += 1) pAp += p[i] * Ap[i];
    if (pAp <= 1e-24) break;

    const alpha = rzOld / pAp;
    let rzNew = 0;
    for (let i = 0; i < nVars; i += 1) {
      x[i] += alpha * p[i];
      r[i] -= alpha * Ap[i];
      z[i] = r[i] / diag[i];
      rzNew += r[i] * z[i];
    }
    const beta = rzNew / rzOld;
    for (let i = 0; i < nVars; i += 1) {
      p[i] = z[i] + beta * p[i];
    }
    rzOld = rzNew;
  }
  return x;
}

/**
 * Method #4: Volume-weighted Huber IRLS log-valuation fit on the connected FX network.
 */
export function fitOnlineHuberFxNetwork(
  edges: readonly OnlineDirectedFxEdge[],
  options: { anchorId?: string; delta?: number; maxIrlsIter?: number; topAnomalies?: number } = {},
): OnlineHuberFxResult {
  const requestedAnchor = (options.anchorId ?? "exalted").toLowerCase();
  const delta = options.delta ?? 0.05;
  const maxIrlsIter = options.maxIrlsIter ?? 20;
  const topAnomaliesLimit = options.topAnomalies ?? 10;

  if (edges.length === 0) {
    return {
      anchorId: requestedAnchor,
      nodeCount: 0,
      edgeCount: 0,
      fairPricesEx: { [requestedAnchor]: 1 },
      hubDeviationsPct: {},
      topAnomalies: [],
      edges: [],
      nodeCategories: {},
    };
  }

  // BFS largest connected component containing anchor
  const adj = new Map<string, Set<string>>();
  for (const e of edges) {
    if (!adj.has(e.fromId)) adj.set(e.fromId, new Set());
    if (!adj.has(e.toId)) adj.set(e.toId, new Set());
    adj.get(e.fromId)!.add(e.toId);
    adj.get(e.toId)!.add(e.fromId);
  }

  let anchorId = requestedAnchor;
  if (!adj.has(anchorId)) {
    anchorId = Array.from(adj.keys()).sort()[0];
  }
  const comp = new Set<string>([anchorId]);
  const queue = [anchorId];
  while (queue.length > 0) {
    const u = queue.shift()!;
    for (const nxt of adj.get(u) ?? []) {
      if (!comp.has(nxt)) {
        comp.add(nxt);
        queue.push(nxt);
      }
    }
  }

  const compEdges = edges.filter((e) => comp.has(e.fromId) && comp.has(e.toId));
  const nodes = Array.from(comp).sort();
  const nodeCategories: Record<string, string> = {};
  for (const e of compEdges) {
    nodeCategories[e.fromId] = e.fromCategory;
    nodeCategories[e.toId] = e.toCategory;
  }

  // Deduplicate undirected pairs keeping highest-volume direction
  const undirectedBest = new Map<string, OnlineDirectedFxEdge>();
  for (const e of compEdges) {
    const k = e.fromId < e.toId ? `${e.fromId}::${e.toId}` : `${e.toId}::${e.fromId}`;
    const prev = undirectedBest.get(k);
    if (!prev || e.volumeEx > prev.volumeEx) undirectedBest.set(k, e);
  }
  const fitEdges = Array.from(undirectedBest.values());

  const anchorIdx = nodes.indexOf(anchorId);
  const varIdx = new Map<string, number>();
  let col = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    if (i === anchorIdx) varIdx.set(nodes[i], -1);
    else varIdx.set(nodes[i], col++);
  }
  const nVars = nodes.length - 1;

  const edgeU = new Int32Array(fitEdges.length);
  const edgeV = new Int32Array(fitEdges.length);
  const edgeY = new Float64Array(fitEdges.length);
  const baseW = new Float64Array(fitEdges.length);
  const effW = new Float64Array(fitEdges.length);

  for (let i = 0; i < fitEdges.length; i += 1) {
    const e = fitEdges[i];
    edgeU[i] = varIdx.get(e.fromId)!;
    edgeV[i] = varIdx.get(e.toId)!;
    edgeY[i] = Math.log(Math.max(e.rate, 1e-12));
    baseW[i] = Math.pow(Math.max(e.volumeEx, 1.0), 0.75);
    effW[i] = baseW[i];
  }

  let theta: Float64Array<ArrayBufferLike> = new Float64Array(nVars);
  if (nVars > 0 && fitEdges.length > 0) {
    for (let it = 0; it < maxIrlsIter; it += 1) {
      const nextTheta = solveWeightedLaplacianPcg(nVars, edgeU, edgeV, edgeY, effW, theta);
      let maxDiff = 0;
      for (let i = 0; i < nVars; i += 1) {
        maxDiff = Math.max(maxDiff, Math.abs(nextTheta[i] - theta[i]));
      }
      theta = nextTheta;
      for (let e = 0; e < fitEdges.length; e += 1) {
        const u = edgeU[e];
        const v = edgeV[e];
        const pred = (u >= 0 ? theta[u] : 0) - (v >= 0 ? theta[v] : 0);
        const absR = Math.abs(pred - edgeY[e]);
        const hw = absR <= delta ? 1.0 : delta / Math.max(absR, 1e-12);
        effW[e] = baseW[e] * hw;
      }
      if (maxDiff < 1e-6) break;
    }
  }

  const logValues: Record<string, number> = {};
  const fairPricesEx: Record<string, number> = {};
  for (const nid of nodes) {
    const ci = varIdx.get(nid)!;
    const lv = ci >= 0 ? theta[ci] : 0;
    logValues[nid] = lv;
    fairPricesEx[nid] = Number(Math.exp(lv).toFixed(6));
  }

  const hubDeviationsPct: Record<string, number> = {};
  for (const hub of ["divine", "chaos"]) {
    if (!(hub in fairPricesEx)) continue;
    const direct = compEdges.filter((e) => e.fromId === hub && e.toId === anchorId);
    if (direct.length > 0) {
      const best = direct.reduce((a, b) => (b.volumeEx > a.volumeEx ? b : a));
      const fitP = fairPricesEx[hub];
      hubDeviationsPct[hub] = Number((((best.rate - fitP) / Math.max(fitP, 1e-9)) * 100).toFixed(2));
    }
  }

  const anomalies: OnlineFxAnomaly[] = fitEdges
    .map((e) => {
      const predLog = logValues[e.fromId] - logValues[e.toId];
      const obsLog = Math.log(Math.max(e.rate, 1e-12));
      const rLog = obsLog - predLog;
      return {
        fromId: e.fromId,
        toId: e.toId,
        fromName: e.fromName,
        toName: e.toName,
        observedRate: Number(e.rate.toPrecision(5)),
        fittedRate: Number(Math.exp(predLog).toPrecision(5)),
        residualPct: Number(((Math.exp(rLog) - 1) * 100).toFixed(2)),
        absLog: Math.abs(rLog),
        volumeEx: Number(e.volumeEx.toFixed(1)),
      };
    })
    .filter((a) => a.absLog >= 0.08)
    .sort((a, b) => b.absLog - a.absLog || b.volumeEx - a.volumeEx)
    .slice(0, topAnomaliesLimit)
    .map((a) => ({
      fromId: a.fromId,
      toId: a.toId,
      fromName: a.fromName,
      toName: a.toName,
      observedRate: a.observedRate,
      fittedRate: a.fittedRate,
      residualPct: a.residualPct,
      volumeEx: a.volumeEx,
    }));

  return {
    anchorId,
    nodeCount: nodes.length,
    edgeCount: fitEdges.length,
    fairPricesEx,
    hubDeviationsPct,
    topAnomalies: anomalies,
    edges: compEdges,
    nodeCategories,
  };
}

/**
 * Compare direct 1-hop vs 2-hop hub (Divine/Chaos/Exalted) conversion paths by total friction
 * = FX spread loss + receive-side gold cost * shadow price lambda_t.
 */
export function findLowestFrictionFxRoutes(
  fit: OnlineHuberFxResult,
  fromId: string,
  toId: string,
  inputQty: number,
  feeSchedule: GoldFeeScheduleConfig,
  options: { lambdaExPerGold?: number; goldCalibrationMultiplier?: number } = {},
): OnlineFxRouteOption[] {
  const f = fromId.toLowerCase();
  const t = toId.toLowerCase();
  if (!(f in fit.fairPricesEx) || !(t in fit.fairPricesEx)) return [];

  const lambda = options.lambdaExPerGold ?? 0.001;
  const calMult = options.goldCalibrationMultiplier ?? 1.0;

  const edgeMap = new Map<string, OnlineDirectedFxEdge>();
  for (const e of fit.edges) {
    const k = `${e.fromId}::${e.toId}`;
    const prev = edgeMap.get(k);
    if (!prev || e.volumeEx > prev.volumeEx) edgeMap.set(k, e);
  }

  const fairInEx = inputQty * fit.fairPricesEx[f];
  const fairToPx = fit.fairPricesEx[t];

  const evalPath = (pathNodes: string[]): OnlineFxRouteOption | null => {
    let qty = inputQty;
    let totalGold = 0;
    for (let i = 0; i < pathNodes.length - 1; i += 1) {
      const u = pathNodes[i];
      const v = pathNodes[i + 1];
      const e = edgeMap.get(`${u}::${v}`);
      if (!e) return null;
      const outQty = qty * e.rate * 0.995; // 0.5% conservative per-hop market spread
      if (outQty <= 0) return null;
      totalGold += legGoldCost(feeSchedule, {
        payAssetId: u,
        payQty: qty,
        payCategory: fit.nodeCategories[u] ?? "currency",
        payPriceEx: fit.fairPricesEx[u] ?? 1,
        receiveAssetId: v,
        receiveQty: outQty,
        receiveCategory: fit.nodeCategories[v] ?? "currency",
        receivePriceEx: fit.fairPricesEx[v] ?? 1,
        calibrationMultiplier: calMult,
      });
      qty = outQty;
    }
    const outValEx = qty * fairToPx;
    const fxLossEx = Math.max(0, fairInEx - outValEx);
    const totalFrictionEx = fxLossEx + totalGold * lambda;
    return {
      path: pathNodes,
      hops: pathNodes.length - 1,
      outputUnits: Number(qty.toFixed(4)),
      impliedValueLossPct: Number(((fxLossEx / Math.max(fairInEx, 1e-9)) * 100).toFixed(3)),
      totalGold,
      totalFrictionEx: Number(totalFrictionEx.toFixed(3)),
    };
  };

  const results: OnlineFxRouteOption[] = [];
  const direct = evalPath([f, t]);
  if (direct) results.push(direct);

  for (const hub of ["divine", "chaos", "exalted"]) {
    if (hub === f || hub === t) continue;
    const r = evalPath([f, hub, t]);
    if (r) results.push(r);
  }

  return results.sort((a, b) => a.totalFrictionEx - b.totalFrictionEx || a.totalGold - b.totalGold);
}
