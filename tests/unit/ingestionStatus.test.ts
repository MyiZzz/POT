import { describe, expect, it } from "vitest";
import { buildCacheFreshness } from "@/lib/ingestion/status";

describe("ingestion status cache freshness", () => {
  it("marks available cache fresh while it is inside the near-hourly target", () => {
    expect(buildCacheFreshness(true, 12, 60)).toMatchObject({
      status: "fresh",
      targetMaxAgeMinutes: 60,
      ageMinutes: 12,
      staleByMinutes: null,
      actionItems: [],
    });
  });

  it("marks available cache stale when it exceeds the near-hourly target", () => {
    const freshness = buildCacheFreshness(true, 195, 60);

    expect(freshness).toMatchObject({
      status: "stale",
      targetMaxAgeMinutes: 60,
      ageMinutes: 195,
      staleByMinutes: 135,
    });
    expect(freshness.actionItems.join(" ")).toContain("cron");
  });

  it("separates missing cache from stale cache", () => {
    expect(buildCacheFreshness(false, null, 60)).toMatchObject({
      status: "missing",
      ageMinutes: null,
      staleByMinutes: null,
    });
  });

  it("marks invalid cache timestamps as unknown freshness", () => {
    expect(buildCacheFreshness(true, null, 60)).toMatchObject({
      status: "unknown",
      ageMinutes: null,
      staleByMinutes: null,
    });
  });
});
