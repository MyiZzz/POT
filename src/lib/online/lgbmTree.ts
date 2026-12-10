import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type LgbmTreeNode =
  | {
      leaf_index: number;
      leaf_value: number;
    }
  | {
      split_index: number;
      split_feature: number;
      threshold: number;
      decision_type: string;
      default_left: boolean;
      missing_type?: string;
      left_child: LgbmTreeNode;
      right_child: LgbmTreeNode;
    };

export type LgbmTreeInfo = {
  tree_index: number;
  num_leaves: number;
  shrinkage: number;
  tree_structure: LgbmTreeNode;
};

export type LgbmDumpModel = {
  name: string;
  version: string;
  num_class: number;
  objective: string;
  average_output?: boolean;
  feature_names: string[];
  tree_info: LgbmTreeInfo[];
};

export type LgbmModelManifest = {
  schema_version: string;
  model_id: string;
  exported_at_utc: string;
  feature_names: string[];
  num_seeds?: number;
  conformal_shift_q10?: number;
  train_leagues: string[];
  blind_test_league: string;
  oos_metrics: {
    n_train: number;
    n_test: number;
    oos_mae_q50: number;
    oos_corr_q50: number;
    oos_q10_empirical_tail_rate: number;
    oos_top20pct_mean_roi: number;
    oos_bot20pct_mean_roi: number;
    conformal_shift_q10?: number;
  };
  files?: string[];
  q50_files?: string[];
  q10_files?: string[];
  golden_fixtures_file?: string;
};

export type LgbmGoldenFixture = {
  index: number;
  features: number[];
  pred_q50: number;
  pred_q10: number;
};

export type LgbmQuantileBundle = {
  manifest: LgbmModelManifest;
  modelQ50: LgbmDumpModel;
  modelQ10: LgbmDumpModel;
  modelsQ50: LgbmDumpModel[];
  modelsQ10: LgbmDumpModel[];
  conformalShiftQ10: number;
};

function isLeafNode(node: LgbmTreeNode): node is { leaf_index: number; leaf_value: number } {
  return "leaf_value" in node;
}

/**
 * Evaluate a single LightGBM binary decision tree from `booster.dump_model()`.
 * Matches LightGBM C++ numerical split semantics (`<=`, NaN -> default_left, Zero missing handling).
 */
export function predictSingleTree(node: LgbmTreeNode, features: readonly number[]): number {
  let cur: LgbmTreeNode = node;
  while (!isLeafNode(cur)) {
    const val = features[cur.split_feature];
    const isNan = val === undefined || Number.isNaN(val);
    const missingType = cur.missing_type ?? "None";
    let goLeft: boolean;
    if (isNan) {
      goLeft = cur.default_left;
    } else if (missingType === "Zero" && val === 0) {
      goLeft = cur.default_left;
    } else if (cur.decision_type === "<=") {
      goLeft = val <= cur.threshold;
    } else if (cur.decision_type === "<") {
      goLeft = val < cur.threshold;
    } else if (cur.decision_type === ">=") {
      goLeft = val >= cur.threshold;
    } else if (cur.decision_type === ">") {
      goLeft = val > cur.threshold;
    } else {
      goLeft = val <= cur.threshold;
    }
    cur = goLeft ? cur.left_child : cur.right_child;
  }
  return cur.leaf_value;
}

/**
 * Evaluate a full LightGBM regression/quantile ensemble (`dump_model()` JSON).
 */
export function predictLgbmModel(model: LgbmDumpModel, features: readonly number[]): number {
  const trees = model.tree_info;
  if (!trees || trees.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < trees.length; i += 1) {
    sum += predictSingleTree(trees[i].tree_structure, features);
  }
  return model.average_output ? sum / trees.length : sum;
}

/**
 * Evaluate single-seed (Stage 3 v1) or multi-seed bagged + conformal q10 (Stage 6 v2) LightGBM bundle.
 */
export function predictLgbmQuantiles(
  bundle: LgbmQuantileBundle,
  features: readonly number[],
): { predQ50: number; predQ10: number } {
  const m50List = bundle.modelsQ50.length > 0 ? bundle.modelsQ50 : [bundle.modelQ50];
  const m10List = bundle.modelsQ10.length > 0 ? bundle.modelsQ10 : [bundle.modelQ10];

  let s50 = 0;
  for (let i = 0; i < m50List.length; i += 1) s50 += predictLgbmModel(m50List[i], features);
  const predQ50 = s50 / m50List.length;

  let s10 = 0;
  for (let i = 0; i < m10List.length; i += 1) s10 += predictLgbmModel(m10List[i], features);
  const predQ10Raw = s10 / m10List.length + (bundle.conformalShiftQ10 ?? 0);
  const predQ10 = m10List.length > 1 || bundle.conformalShiftQ10 !== 0 ? Math.min(predQ10Raw, predQ50) : predQ10Raw;

  return { predQ50, predQ10 };
}

const bundleCache = new Map<string, LgbmQuantileBundle>();

export function defaultStage3ModelDir(cwd: string = process.cwd()): string {
  return path.join(cwd, "artifacts", "models", "stage3_lgbm_v1");
}

export function defaultStage6ModelDir(cwd: string = process.cwd()): string {
  return path.join(cwd, "artifacts", "models", "stage6_lgbm_v2");
}

export function defaultProductionModelDir(cwd: string = process.cwd()): string {
  const s6 = defaultStage6ModelDir(cwd);
  if (existsSync(path.join(s6, "manifest.json"))) return s6;
  return defaultStage3ModelDir(cwd);
}

export function loadLgbmQuantileBundle(modelDir: string = defaultProductionModelDir()): LgbmQuantileBundle {
  const resolved = path.resolve(modelDir);
  const hit = bundleCache.get(resolved);
  if (hit) return hit;

  const manifest = JSON.parse(readFileSync(path.join(resolved, "manifest.json"), "utf8")) as LgbmModelManifest;
  const q50Files = manifest.q50_files && manifest.q50_files.length > 0 ? manifest.q50_files : ["model_q50.json"];
  const q10Files = manifest.q10_files && manifest.q10_files.length > 0 ? manifest.q10_files : ["model_q10.json"];

  const modelsQ50 = q50Files.map(
    (f) => JSON.parse(readFileSync(path.join(resolved, f), "utf8")) as LgbmDumpModel,
  );
  const modelsQ10 = q10Files.map(
    (f) => JSON.parse(readFileSync(path.join(resolved, f), "utf8")) as LgbmDumpModel,
  );

  const bundle: LgbmQuantileBundle = {
    manifest,
    modelQ50: modelsQ50[0],
    modelQ10: modelsQ10[0],
    modelsQ50,
    modelsQ10,
    conformalShiftQ10: manifest.conformal_shift_q10 ?? 0,
  };
  bundleCache.set(resolved, bundle);
  return bundle;
}
