export const DEFAULT_REALM = "poe2" as const;
export const DEFAULT_LEAGUE = "Forbidden Rites";

export type Realm = typeof DEFAULT_REALM;

export type SourceStatus = "ok" | "degraded" | "down" | "disabled";

export type DataSourceKind =
  | "market"
  | "recipe"
  | "static"
  | "reference"
  | "optional-official";

export type SourceReliability =
  | "primary"
  | "secondary"
  | "reference-only"
  | "disabled";

export type SourceRegistryEntry = {
  id: string;
  name: string;
  kind: DataSourceKind;
  reliability: SourceReliability;
  baseUrl: string;
  hasDocumentedApi: boolean;
  allowedForAutomatedFetch: boolean | "unknown";
  refreshCadenceMinutes: number | null;
  requiresAuth: boolean;
  implemented: boolean;
  notes: string;
};

export type SourceHealth = {
  sourceId: string;
  status: SourceStatus;
  lastCheckedAt: string;
  lastSuccessAt?: string;
  lastFailureAt?: string;
  freshnessMinutes: number | null;
  rateLimitPolicy: string;
  sampleItemCount: number;
  errorMessage?: string;
  endpoint?: string;
};

export type RawSample = {
  sourceId: string;
  capturedAt: string;
  endpoint: string;
  statusCode?: number;
  excerpt: string;
};

export type PricePoint = {
  time: string;
  priceEx: number;
  quantity?: number;
};

export type MarketSnapshot = {
  sourceId: string;
  league: string;
  realm: Realm;
  capturedAt: string;
  assetId: string;
  assetName: string;
  category: string;
  subcategory?: string;
  iconUrl?: string;
  metadata?: Record<string, unknown>;
  priceEx: number;
  priceDiv?: number;
  priceChaos?: number;
  buyPriceEx?: number;
  sellPriceEx?: number;
  volume1h?: number;
  volume24h?: number;
  supply?: number;
  demand?: number;
  confidence: number;
  sourcePriceFields: Record<string, string | number | null>;
  rawExcerpt?: string;
  history?: PricePoint[];
};

export type ExchangeRateEdge = {
  sourceId: string;
  league: string;
  realm: Realm;
  capturedAt: string;
  fromAssetId: string;
  fromAssetName: string;
  fromCategory?: string;
  fromSubcategory?: string;
  fromIconUrl?: string;
  fromMetadata?: Record<string, unknown>;
  toAssetId: string;
  toAssetName: string;
  toCategory?: string;
  toSubcategory?: string;
  toIconUrl?: string;
  toMetadata?: Record<string, unknown>;
  rate: number;
  fromPriceEx?: number;
  toPriceEx?: number;
  volumeEx?: number;
  stock?: number;
  fromVolumeTraded?: number;
  toVolumeTraded?: number;
  fromHighestStock?: number;
  toHighestStock?: number;
  goldCost?: number;
  confidence: number;
};

export type RecipeRule = {
  id: string;
  inputAssetName: string;
  outputAssetName: string;
  inputQuantity: number;
  outputQuantity: number;
  sourceId: string;
  confidence: number;
  notes: string;
};

export type MarketState = {
  refreshedAt: string;
  league: string;
  realm: Realm;
  sourceHealth: SourceHealth[];
  snapshots: MarketSnapshot[];
  exchangeEdges: ExchangeRateEdge[];
  recipes: RecipeRule[];
  rawSamples: RawSample[];
  notes: string[];
};

export type SourceRef = {
  sourceId: string;
  assetId?: string;
  assetName?: string;
  category?: string;
  iconUrl?: string;
  capturedAt: string;
  priceField: string;
  priceEx?: number;
  endpoint?: string;
};

export type StrategyType =
  | "cross_currency_flip"
  | "recipe_3_to_1"
  | "triangular"
  | "quadrilateral"
  | "multi_hop";

export type StrategyFamilyLabel = "baseline" | "experimental";

export type StrategyStep = {
  action: "buy" | "sell" | "convert" | "craft" | "verify";
  assetName: string;
  assetIconUrl?: string;
  outputAssetName?: string;
  outputAssetIconUrl?: string;
  quantity: number;
  expectedOutputQuantity?: number;
  dustQuantity?: number;
  dustEx?: number;
  priceEx?: number;
  notes: string;
};

export type WearBreakdown = {
  goldCost: number;
  goldCostExEquivalent: number;
  slippageWearEx: number;
  staleDataWearEx: number;
  sourceDisagreementWearEx: number;
  volatilityWearEx: number;
  totalWearEx: number;
};

export type StrategyLiveBreakEven = {
  maxBuyPriceEx?: number;
  minSellPriceEx?: number;
  minLoopMultiplier?: number;
  maxSlippageTolerancePct?: number;
  summary: string;
};

export type StrategyLagResilience = {
  tier: "high" | "medium" | "low";
  makerReady: boolean;
  executionMode: "maker_preferred" | "hybrid_limit" | "verify_only";
  lagHorizonMinutes: number;
  volatilityDragRoi: number;
  lagAdjustedNetRoi: number;
  lagAdjustedNetProfitEx: number;
  makerSpreadEdgeRoi: number;
  makerAdjustedNetRoi: number;
  persistenceScore: number;
  historicalSpreadSurvivalRatio?: number;
  liveBreakEven: StrategyLiveBreakEven;
  rationale: string;
};

export type Strategy = {
  id: string;
  type: StrategyType;
  familyLabel: StrategyFamilyLabel;
  title: string;
  league: string;
  realm: Realm;
  generatedAt: string;
  freshnessMinutes: number;
  steps: StrategyStep[];
  capitalRequiredEx: number;
  grossProfitEx: number;
  grossRoi: number;
  sourceDisagreement: number;
  spreadPersistence: number;
  routeIdealGrossRoi?: number;
  routeRealizedGrossRoi?: number;
  routeRoundingRoiDrag?: number;
  routeEvaluatedSizeCount?: number;
  routeSelectedSizeEx?: number;
  routeSizingNetRoiMin?: number;
  routeSizingNetRoiMax?: number;
  wear: WearBreakdown;
  netProfitEx: number;
  netRoi: number;
  expectedNetRoiNext1h: number;
  volumeMinEx: number;
  maxRecommendedSizeEx: number;
  roundingLossEx: number;
  liquidityScore: number;
  predictionScore: number;
  fillProbabilityEstimate: number;
  riskLevel: "low" | "medium" | "high";
  riskReasons: string[];
  predictionExplanation: string[];
  sourceRefs: SourceRef[];
  manualExecution: string[];
  rejectConditions: string[];
  lagResilience?: StrategyLagResilience;
};

export type ScanOptions = {
  league?: string;
  realm?: Realm;
  top?: number;
  minRoi?: number;
  minLiquidity?: number;
  minSpreadPersistence?: number;
  maxSourceDisagreement?: number;
  graphMaxEdges?: number;
  graphMaxOutgoing?: number;
  lagResilientOnly?: boolean;
};

export type BacktestTrade = {
  strategyId: string;
  type: StrategyType;
  openedAt: string;
  closedAt: string;
  netRoi: number;
  netProfitEx: number;
  capitalUsedEx: number;
  goldConsumed: number;
  outcome: "win" | "loss" | "rejected";
  reason: string;
};

export type BacktestResult = {
  from: string;
  to: string;
  league: string;
  capitalEx: number;
  totalGrossRoi: number;
  totalNetRoi: number;
  winRate: number;
  averageNetRoi: number;
  medianNetRoi: number;
  maxDrawdown: number;
  capitalUtilization: number;
  goldConsumed: number;
  strategiesGenerated: number;
  strategiesRejected: number;
  falsePositiveRateProxy: number;
  byType: Record<StrategyType, { count: number; netRoi: number; winRate: number }>;
  equityCurve: { time: string; equityEx: number }[];
  failureReasons: Record<string, number>;
  trades: BacktestTrade[];
};
