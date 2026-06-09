import { describe, expect, it } from "vitest";
import {
  FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES,
  poe2ScoutCurrencyCategoriesFromResponse,
  poe2ScoutUniqueCategoriesFromResponse,
} from "@/lib/sources/poe2scout";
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

  it("discovers POE2Scout currency categories from the categories endpoint", () => {
    const categories = poe2ScoutCurrencyCategoriesFromResponse({
      CurrencyCategories: [
        { ApiId: "currency", Label: "Currency", Icon: "" },
        { ApiId: "ritual", Label: "Ritual Omens", Icon: "" },
        { ApiId: "uncutgems", Label: "Uncut Gems", Icon: "" },
        { ApiId: "lineagesupportgems", Label: "Lineage Support Gems", Icon: "" },
      ],
      UniqueCategories: [
        { ApiId: "weapon", Label: "Weapons", Icon: "" },
      ],
    });

    expect(categories).toEqual(["currency", "lineagesupportgems", "ritual", "uncutgems"]);
  });

  it("falls back to built-in POE2Scout currency categories when discovery is empty", () => {
    expect(poe2ScoutCurrencyCategoriesFromResponse({ CurrencyCategories: [] })).toEqual([...FALLBACK_POE2SCOUT_CURRENCY_CATEGORIES]);
  });

  it("discovers POE2Scout unique item categories separately from currency surfaces", () => {
    expect(poe2ScoutUniqueCategoriesFromResponse({
      CurrencyCategories: [
        { ApiId: "currency", Label: "Currency", Icon: "" },
      ],
      UniqueCategories: [
        { ApiId: "weapon", Label: "Weapons", Icon: "" },
        { ApiId: "armour", Label: "Armour", Icon: "" },
        { ApiId: "accessory", Label: "Accessories", Icon: "" },
      ],
    })).toEqual(["accessory", "armour", "weapon"]);
  });
});
