import { describe, expect, it } from "vitest";
import { sourceRegistry } from "@/lib/sources/sourceRegistry";

describe("source registry", () => {
  it("keeps reference and optional official sources out of automatic collection by default", () => {
    const divineTendies = sourceRegistry.find((source) => source.id === "divine_tendies");
    const gggCx = sourceRegistry.find((source) => source.id === "ggg_cxapi");

    expect(divineTendies?.implemented).toBe(false);
    expect(divineTendies?.reliability).toBe("reference-only");
    expect(gggCx?.implemented).toBe(false);
    expect(gggCx?.requiresAuth).toBe(true);
  });
});
