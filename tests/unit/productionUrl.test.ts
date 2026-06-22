import { describe, expect, it } from "vitest";
import { productionUrlFromSources } from "@/lib/ingestion/productionUrl";

describe("production URL selection", () => {
  it("prefers explicit production URL over environment fallbacks", () => {
    expect(productionUrlFromSources(" https://explicit.example.test ", {
      POT_PRODUCTION_URL: "https://pot-env.example.test",
      REFRESH_URL: "https://refresh.example.test",
    })).toBe("https://explicit.example.test");
  });

  it("uses POT_PRODUCTION_URL before REFRESH_URL", () => {
    expect(productionUrlFromSources(undefined, {
      POT_PRODUCTION_URL: " https://pot-env.example.test ",
      REFRESH_URL: "https://refresh.example.test",
    })).toBe("https://pot-env.example.test");
  });

  it("falls back to REFRESH_URL for phase and deployment checks", () => {
    expect(productionUrlFromSources(undefined, {
      REFRESH_URL: " https://refresh.example.test ",
    })).toBe("https://refresh.example.test");
  });

  it("uses the site origin when REFRESH_URL points at the protected cron endpoint", () => {
    expect(productionUrlFromSources(undefined, {
      REFRESH_URL: " https://pot.example.test/api/cron/refresh?force=1&secret=do-not-report ",
    })).toBe("https://pot.example.test");
  });

  it("removes accidental paths from bare host production URL values", () => {
    expect(productionUrlFromSources(" pot.example.test/api/ingestion?format=json ", {})).toBe("pot.example.test");
  });

  it("ignores blank URL sources", () => {
    expect(productionUrlFromSources(" ", {
      POT_PRODUCTION_URL: "",
      REFRESH_URL: "  ",
    })).toBeUndefined();
  });
});
