import { readFileSync } from "node:fs";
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
  };
  files: string[];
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
 * Note: LightGBM already bakes learning-rate `shrinkage` into each tree's `leaf_value`.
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

export function predictLgbmQuantiles(
  bundle: LgbmQuantileBundle,
  features: readonly number[],
): { predQ50: number; predQ10: number } {
  return {
    predQ50: predictLgbmModel(bundle.modelQ50, features),
    predQ10: predictLgbmModel(bundle.modelQ10, features),
  };
}

let cachedBundle: { dir: string; bundle: LgbmQuantileBundle } | null = null;

export function defaultStage3ModelDir(cwd: string = process.cwd()): string {
  return path.join(cwd, "artifacts", "models", "stage3_lgbm_v1");
}

export function loadLgbmQuantileBundle(modelDir: string = defaultStage3ModelDir()): LgbmQuantileBundle {
  const resolved = path.resolve(modelDir);
  if (cachedBundle && cachedBundle.dir === resolved) {
    return cachedBundle.bundle;
  }
  const manifest = JSON.parse(readFileSync(path.join(resolved, "manifest.json"), "utf8")) as LgbmModelManifest;
  const modelQ50 = JSON.parse(readFileSync(path.join(resolved, "model_q50.json"), "utf8")) as LgbmDumpModel;
  const modelQ10 = JSON.parse(readFileSync(path.join(resolved, "model_q10.json"), "utf8")) as LgbmDumpModel;
  const bundle: LgbmQuantileBundle = { manifest, modelQ50, modelQ10 };
  cachedBundle = { dir: resolved, bundle };
  return bundle;
}
