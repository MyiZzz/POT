import { round } from "@/lib/market/currencyUnits";
import type { ExchangeRateEdge, StrategyStep } from "@/lib/types";
import { routeProduct } from "@/lib/strategies/graph/routePricing";

export type RouteExecutionLeg = {
  edge: ExchangeRateEdge;
  inputQuantity: number;
  exactOutputQuantity: number;
  outputQuantity: number;
  dustQuantity: number;
  dustEx: number;
};

export type RouteExecutionPlan = {
  feasible: boolean;
  startingQuantity: number;
  finalQuantity: number;
  idealFinalQuantity: number;
  realizedProduct: number;
  idealProduct: number;
  roundingLossEx: number;
  legs: RouteExecutionLeg[];
  steps: StrategyStep[];
  manualExecution: string[];
  abortConditions: string[];
  rejectionReason?: string;
};

type BuildRouteExecutionPlanOptions = {
  capitalEx: number;
  maxStartingQuantity?: number;
};

const DEFAULT_MAX_STARTING_QUANTITY = 100_000;

function edgePriceEx(edge: ExchangeRateEdge): number {
  return Number.isFinite(edge.fromPriceEx) && edge.fromPriceEx && edge.fromPriceEx > 0 ? edge.fromPriceEx : 1;
}

function outputPriceEx(edge: ExchangeRateEdge): number {
  return Number.isFinite(edge.toPriceEx) && edge.toPriceEx && edge.toPriceEx > 0 ? edge.toPriceEx : 0;
}

function minimumIntegerStartingQuantity(edges: ExchangeRateEdge[], maxStartingQuantity: number): number | null {
  let startingQuantity = 1;

  for (let attempt = 0; attempt < edges.length * 8; attempt += 1) {
    let quantity = startingQuantity;
    let increased = false;
    for (const edge of edges) {
      const exactOutput = quantity * edge.rate;
      if (exactOutput < 1) {
        startingQuantity = Math.min(maxStartingQuantity, Math.max(startingQuantity + 1, Math.ceil(startingQuantity / exactOutput)));
        increased = true;
        break;
      }
      quantity = Math.floor(exactOutput);
    }
    if (!increased) {
      return startingQuantity;
    }
    if (startingQuantity >= maxStartingQuantity) {
      return null;
    }
  }

  return null;
}

function startingQuantityFromCapital(edge: ExchangeRateEdge, capitalEx: number): number {
  return Math.max(1, Math.floor(capitalEx / edgePriceEx(edge)));
}

function infeasiblePlan(reason: string, idealProduct: number): RouteExecutionPlan {
  return {
    feasible: false,
    startingQuantity: 0,
    finalQuantity: 0,
    idealFinalQuantity: 0,
    realizedProduct: 0,
    idealProduct,
    roundingLossEx: 0,
    legs: [],
    steps: [],
    manualExecution: [],
    abortConditions: [reason],
    rejectionReason: reason,
  };
}

export function buildRouteExecutionPlan(
  edges: ExchangeRateEdge[],
  options: BuildRouteExecutionPlanOptions,
): RouteExecutionPlan {
  const idealProduct = routeProduct(edges);
  if (edges.length === 0) {
    return infeasiblePlan("Route has no exchange legs.", idealProduct);
  }
  if (!edges.every((edge) => edge.rate > 0)) {
    return infeasiblePlan("Route contains a non-positive exchange rate.", idealProduct);
  }

  const maxStartingQuantity = options.maxStartingQuantity ?? DEFAULT_MAX_STARTING_QUANTITY;
  const minimumQuantity = minimumIntegerStartingQuantity(edges, maxStartingQuantity);
  if (minimumQuantity === null) {
    return infeasiblePlan("Route cannot produce integer output quantities within the starting-size cap.", idealProduct);
  }

  const startingQuantity = Math.max(minimumQuantity, startingQuantityFromCapital(edges[0], options.capitalEx));
  if (startingQuantity > maxStartingQuantity) {
    return infeasiblePlan("Route requires a starting size above the configured cap.", idealProduct);
  }

  const legs: RouteExecutionLeg[] = [];
  let currentQuantity = startingQuantity;

  for (const edge of edges) {
    const inputQuantity = Math.floor(currentQuantity);
    const exactOutputQuantity = inputQuantity * edge.rate;
    const outputQuantity = Math.floor(exactOutputQuantity);
    if (outputQuantity < 1) {
      return infeasiblePlan(`Route leg ${edge.fromAssetName} -> ${edge.toAssetName} rounds below one output unit.`, idealProduct);
    }
    const dustQuantity = exactOutputQuantity - outputQuantity;
    const dustEx = dustQuantity * outputPriceEx(edge);
    legs.push({
      edge,
      inputQuantity,
      exactOutputQuantity,
      outputQuantity,
      dustQuantity,
      dustEx,
    });
    currentQuantity = outputQuantity;
  }

  const finalQuantity = currentQuantity;
  const idealFinalQuantity = startingQuantity * idealProduct;
  const realizedProduct = finalQuantity / startingQuantity;
  const roundingLossEx = Math.max(0, legs.reduce((sum, leg) => sum + leg.dustEx, 0));
  const abortConditions = [
    ...legs.map((leg, index) =>
      `Step ${index + 1}: abort if ${leg.edge.fromAssetName} -> ${leg.edge.toAssetName} returns fewer than ${round(leg.outputQuantity)} ${leg.edge.toAssetName} from ${round(leg.inputQuantity)} ${leg.edge.fromAssetName}.`,
    ),
    `Abort if final loop output is below ${round(startingQuantity)} ${edges[0].fromAssetName}; expected integer loop output is ${round(finalQuantity)} ${edges[0].fromAssetName}.`,
    `Abort if route dust exceeds the estimated ${round(roundingLossEx)} Ex rounding loss before gold and wear.`,
  ];
  const manualExecution = [
    ...legs.map((leg, index) => {
      const closesLoop = index === legs.length - 1;
      const closeText = closesLoop ? ` to close back into ${edges[0].fromAssetName}` : "";
      return `Step ${index + 1}: verify the visible quote, then convert ${round(leg.inputQuantity)} ${leg.edge.fromAssetName} into at least ${round(leg.outputQuantity)} ${leg.edge.toAssetName}${closeText}; abort if the visible quote would round lower.`;
    }),
    `Expected integer loop output is ${round(finalQuantity)} ${edges[0].fromAssetName} from ${round(startingQuantity)} starting units after ${legs.length} conversion legs.`,
    "Run one smallest-size conversion loop first.",
  ];

  return {
    feasible: true,
    startingQuantity,
    finalQuantity,
    idealFinalQuantity,
    realizedProduct,
    idealProduct,
    roundingLossEx: round(roundingLossEx),
    legs,
    steps: legs.map((leg, index) => ({
      action: "convert",
      assetName: `${leg.edge.fromAssetName} -> ${leg.edge.toAssetName}`,
      assetIconUrl: leg.edge.fromIconUrl,
      outputAssetName: leg.edge.toAssetName,
      outputAssetIconUrl: leg.edge.toIconUrl,
      quantity: round(leg.inputQuantity),
      expectedOutputQuantity: round(leg.outputQuantity),
      dustQuantity: round(leg.dustQuantity),
      dustEx: round(leg.dustEx),
      priceEx: leg.edge.fromPriceEx,
      notes: `Step ${index + 1}: manually convert ${round(leg.inputQuantity)} ${leg.edge.fromAssetName}; expected integer output ${round(leg.outputQuantity)} ${leg.edge.toAssetName} at source rate ${leg.edge.rate.toFixed(5)}. Estimated dust ${round(leg.dustQuantity)} ${leg.edge.toAssetName}.`,
    })),
    manualExecution,
    abortConditions,
  };
}
