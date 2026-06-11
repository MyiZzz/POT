import { describe, expect, it } from "vitest";
import { localeHref, resolveLocale } from "@/lib/i18n";

describe("i18n routing", () => {
  it("adds zh-Hant locale without corrupting existing query strings", () => {
    expect(localeHref("/market", "zh-Hant")).toBe("/market?lang=zh-Hant");
    expect(localeHref("/market?category=currency", "zh-Hant")).toBe("/market?category=currency&lang=zh-Hant");
    expect(localeHref("/market?category=currency&lang=zh-Hant", "zh-Hant")).toBe(
      "/market?category=currency&lang=zh-Hant",
    );
    expect(localeHref("/market?category=currency", "en")).toBe("/market?category=currency");
  });

  it("resolves locale from the first lang value", () => {
    expect(resolveLocale({ lang: "zh-Hant" })).toBe("zh-Hant");
    expect(resolveLocale({ lang: ["zh-Hant", "en"] })).toBe("zh-Hant");
    expect(resolveLocale({ lang: "en" })).toBe("en");
  });
});
