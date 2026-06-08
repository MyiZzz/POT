import { Hammer, Repeat2, Route, Workflow } from "lucide-react";
import type { StrategyType } from "@/lib/types";

export function StrategyGlyph({ type }: { type: StrategyType }) {
  const Icon =
    type === "recipe_3_to_1"
      ? Hammer
      : type === "cross_currency_flip"
        ? Repeat2
        : type === "triangular"
          ? Route
          : Workflow;

  return (
    <span className={`itemGlyph ${type}`} aria-hidden>
      <Icon size={15} />
    </span>
  );
}
