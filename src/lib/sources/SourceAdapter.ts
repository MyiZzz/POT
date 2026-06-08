import type {
  ExchangeRateEdge,
  MarketSnapshot,
  RecipeRule,
  RawSample,
  Realm,
  SourceHealth,
} from "@/lib/types";

export type SourceContext = {
  league: string;
  realm: Realm;
  capturedAt: string;
};

export type SourceRefreshResult = {
  health: SourceHealth;
  snapshots: MarketSnapshot[];
  exchangeEdges: ExchangeRateEdge[];
  recipes: RecipeRule[];
  rawSamples: RawSample[];
  notes: string[];
};

export interface SourceAdapter {
  id: string;
  validate(context: SourceContext): Promise<SourceHealth>;
  refresh(context: SourceContext): Promise<SourceRefreshResult>;
}
