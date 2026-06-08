import { assetKey } from "@/lib/market/snapshots";
import type { MarketSnapshot, RecipeRule } from "@/lib/types";

const PREFIX_CHAIN = ["Lesser ", "", "Greater ", "Perfect "];

function canonicalRecipeId(input: string, output: string): string {
  return `recipe:${assetKey(input).replace(/\s+/g, "-")}:${assetKey(output).replace(/\s+/g, "-")}`;
}

function possibleNextNames(name: string): string[] {
  if (name.startsWith("Lesser ")) {
    const base = name.slice("Lesser ".length);
    return [base, `Greater ${base}`];
  }
  if (name.startsWith("Greater ")) {
    const base = name.slice("Greater ".length);
    return [`Perfect ${base}`];
  }
  if (!PREFIX_CHAIN.some((prefix) => prefix && name.startsWith(prefix))) {
    return [`Greater ${name}`, `Perfect ${name}`];
  }
  return [];
}

export function buildRecipeRulesFromSnapshots(snapshots: MarketSnapshot[], existing: RecipeRule[] = []): RecipeRule[] {
  const byName = new Map(snapshots.map((snapshot) => [assetKey(snapshot.assetName), snapshot.assetName]));
  const rules = new Map<string, RecipeRule>();
  for (const rule of existing) {
    rules.set(rule.id, rule);
  }

  for (const snapshot of snapshots) {
    if (!["runes", "essences", "delirium", "fragments", "breach", "verisium", "vaal"].includes(snapshot.category)) {
      continue;
    }
    for (const outputName of possibleNextNames(snapshot.assetName)) {
      const canonicalOutput = byName.get(assetKey(outputName));
      if (!canonicalOutput) {
        continue;
      }
      const id = canonicalRecipeId(snapshot.assetName, canonicalOutput);
      rules.set(id, {
        id,
        inputAssetName: snapshot.assetName,
        outputAssetName: canonicalOutput,
        inputQuantity: 3,
        outputQuantity: 1,
        sourceId: "poe2db",
        confidence: 0.72,
        notes: "Generated only from clear adjacent 3:1 naming families. Manually verify the Reforging Bench recipe before executing.",
      });
    }
  }

  return [...rules.values()];
}
