export type Migration = {
  id: string;
  title: string;
  sql: string;
};

export const MIGRATIONS: Migration[] = [
  {
    id: "0001_postgres_foundation",
    title: "Postgres market warehouse foundation",
    sql: `
CREATE TABLE IF NOT EXISTS pot_schema_migrations (
  id text PRIMARY KEY,
  title text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
  run_id text PRIMARY KEY,
  mode text NOT NULL,
  source_id text,
  league text NOT NULL,
  realm text NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  status text NOT NULL,
  rows_inserted integer NOT NULL DEFAULT 0,
  rows_updated integer NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text
);

CREATE TABLE IF NOT EXISTS assets (
  canonical_asset_id text PRIMARY KEY,
  display_name text NOT NULL,
  normalized_name text NOT NULL,
  category text NOT NULL,
  subcategory text,
  icon_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_ids jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_aliases (
  alias_id text PRIMARY KEY,
  canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  source_id text NOT NULL,
  source_asset_id text NOT NULL,
  alias_name text NOT NULL,
  normalized_alias_name text NOT NULL,
  first_seen_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL,
  UNIQUE (source_id, source_asset_id)
);

CREATE TABLE IF NOT EXISTS market_snapshots_hourly (
  source_id text NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  asset_id text NOT NULL,
  canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  snapshot_hour timestamptz NOT NULL,
  captured_at timestamptz NOT NULL,
  price_ex numeric,
  price_div numeric,
  price_chaos numeric,
  volume numeric,
  stock numeric,
  demand numeric,
  confidence numeric NOT NULL,
  raw_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)
);

CREATE TABLE IF NOT EXISTS exchange_pairs_hourly (
  source_id text NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  from_asset_id text NOT NULL,
  to_asset_id text NOT NULL,
  from_canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  to_canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  snapshot_hour timestamptz NOT NULL,
  captured_at timestamptz NOT NULL,
  rate numeric NOT NULL,
  reverse_rate numeric,
  volume numeric,
  stock numeric,
  gold_cost numeric,
  confidence numeric NOT NULL,
  raw_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, league, realm, from_asset_id, to_asset_id, snapshot_hour)
);

CREATE TABLE IF NOT EXISTS item_history_hourly (
  source_id text NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  asset_id text NOT NULL,
  canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  snapshot_hour timestamptz NOT NULL,
  price_ex numeric,
  quantity numeric,
  raw_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, league, realm, asset_id, snapshot_hour)
);

CREATE TABLE IF NOT EXISTS daily_market_stats (
  source_id text NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  asset_id text NOT NULL,
  canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  market_date date NOT NULL,
  open_ex numeric,
  high_ex numeric,
  low_ex numeric,
  close_ex numeric,
  volume numeric,
  raw_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, league, realm, asset_id, market_date)
);

CREATE TABLE IF NOT EXISTS source_health (
  source_id text NOT NULL,
  checked_at timestamptz NOT NULL,
  status text NOT NULL,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  freshness_minutes integer,
  rate_limit_policy text NOT NULL,
  sample_item_count integer NOT NULL DEFAULT 0,
  endpoint text,
  error_message text,
  raw_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (source_id, checked_at)
);

CREATE TABLE IF NOT EXISTS raw_samples (
  sample_hash text PRIMARY KEY,
  source_id text NOT NULL,
  captured_at timestamptz NOT NULL,
  endpoint text NOT NULL,
  status_code integer,
  excerpt text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS strategies (
  strategy_id text PRIMARY KEY,
  strategy_type text NOT NULL,
  label text NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  generated_at timestamptz NOT NULL,
  net_roi numeric NOT NULL,
  risk_level text NOT NULL,
  payload jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS strategy_runs (
  run_id text PRIMARY KEY,
  generated_at timestamptz NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  baseline_strategy_count integer NOT NULL DEFAULT 0,
  experimental_strategy_count integer NOT NULL DEFAULT 0,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS strategy_edges (
  strategy_id text NOT NULL REFERENCES strategies(strategy_id) ON DELETE CASCADE,
  edge_index integer NOT NULL,
  from_asset_id text,
  to_asset_id text,
  rate numeric,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (strategy_id, edge_index)
);

CREATE TABLE IF NOT EXISTS strategy_playbooks (
  strategy_id text PRIMARY KEY REFERENCES strategies(strategy_id) ON DELETE CASCADE,
  playbook jsonb NOT NULL,
  abort_conditions jsonb NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS quant_signal_runs (
  run_id text PRIMARY KEY,
  generated_at timestamptz NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS quant_signals (
  signal_id text PRIMARY KEY,
  run_id text NOT NULL REFERENCES quant_signal_runs(run_id) ON DELETE CASCADE,
  canonical_asset_id text NOT NULL REFERENCES assets(canonical_asset_id) ON DELETE CASCADE,
  label text NOT NULL,
  family text NOT NULL,
  score numeric NOT NULL,
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  generated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS backtest_runs (
  run_id text PRIMARY KEY,
  generated_at timestamptz NOT NULL,
  league text NOT NULL,
  realm text NOT NULL,
  from_time timestamptz,
  to_time timestamptz,
  payload jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS backtest_trades (
  run_id text NOT NULL REFERENCES backtest_runs(run_id) ON DELETE CASCADE,
  trade_index integer NOT NULL,
  strategy_id text NOT NULL,
  opened_at timestamptz NOT NULL,
  closed_at timestamptz NOT NULL,
  net_roi numeric NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY (run_id, trade_index)
);

CREATE INDEX IF NOT EXISTS idx_market_snapshots_asset_hour
  ON market_snapshots_hourly (canonical_asset_id, snapshot_hour DESC);

CREATE INDEX IF NOT EXISTS idx_exchange_pairs_hour
  ON exchange_pairs_hourly (snapshot_hour DESC, source_id, league, realm);

CREATE INDEX IF NOT EXISTS idx_source_health_latest
  ON source_health (source_id, checked_at DESC);
`,
  },
  {
    id: "0002_strategy_run_membership",
    title: "Strategy research run membership",
    sql: `
ALTER TABLE strategies
  ADD COLUMN IF NOT EXISTS run_id text;

UPDATE strategies
SET run_id = regexp_replace(strategy_id, ':[^:]+$', '')
WHERE run_id IS NULL
  AND strategy_id LIKE 'strategy-scan:%';

CREATE INDEX IF NOT EXISTS idx_strategies_run_id
  ON strategies (run_id);
`,
  },
];

export const REQUIRED_TABLES = [
  "pot_schema_migrations",
  "ingestion_runs",
  "assets",
  "asset_aliases",
  "market_snapshots_hourly",
  "exchange_pairs_hourly",
  "item_history_hourly",
  "daily_market_stats",
  "source_health",
  "raw_samples",
  "strategy_runs",
  "strategies",
  "strategy_edges",
  "strategy_playbooks",
  "quant_signal_runs",
  "quant_signals",
  "backtest_runs",
  "backtest_trades",
] as const;
